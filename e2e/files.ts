// Small documents of every format that the library shows, made here so that nothing has to be kept.
import { deflateSync } from 'node:zlib';
import { strToU8, zipSync } from '../packages/site/node_modules/fflate/esm/index.mjs';

const crc = (bytes: Buffer): number => {
  let value = ~0;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return ~value >>> 0;
};
const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE(crc(body));
  return Buffer.concat([size, body, check]);
};

/** Noise, because a plain surface would be small in any case. */
export function png(width: number, height: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8);
  const rows = Buffer.alloc((width * 3 + 1) * height);
  let seed = 1;
  for (let i = 0; i < rows.length; i++) {
    seed = (seed * 48271) % 2147483647;
    rows[i] = i % (width * 3 + 1) === 0 ? 0 : seed & 63;
  }
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect x="10" y="60" width="120" height="80" fill="none" stroke="#1f2a37" stroke-width="4"/><rect x="250" y="60" width="120" height="80" fill="#c8893b"/><path d="M130 100H250" stroke="#1f2a37" stroke-width="4"/></svg>';

const zip = (files: Record<string, string | Buffer>) =>
  Buffer.from(
    zipSync(
      Object.fromEntries(
        Object.entries(files).map(([name, content]) => [
          name,
          typeof content === 'string' ? strToU8(content) : new Uint8Array(content),
        ]),
      ),
    ),
  );

const OFFICE = 'http://schemas.openxmlformats.org';
const RELATIONS = `${OFFICE}/officeDocument/2006/relationships`;
const relations = (...targets: [id: string, type: string, target: string][]) =>
  `<Relationships xmlns="${OFFICE}/package/2006/relationships">${targets
    .map(
      ([id, type, target]) =>
        `<Relationship Id="${id}" Type="${RELATIONS}/${type}" Target="${target}"/>`,
    )
    .join('')}</Relationships>`;
const types = (...parts: [name: string, type: string][]) =>
  `<Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${parts
    .map(
      ([name, type]) =>
        `<Override PartName="${name}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`,
    )
    .join('')}</Types>`;

export const epub = () =>
  zip({
    mimetype: 'application/epub+zip',
    'META-INF/container.xml':
      '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>',
    'OEBPS/book.opf': `<package xmlns="http://www.idpf.org/2007/opf"><manifest>
      <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
      <item id="a" href="text/a.xhtml" media-type="application/xhtml+xml"/>
      <item id="b" href="text/b.xhtml" media-type="application/xhtml+xml"/>
      </manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>`,
    'OEBPS/nav.xhtml':
      '<html xmlns="http://www.w3.org/1999/xhtml"><body><nav><ol><li><a href="text/a.xhtml">Spiediens</a></li><li><a href="text/b.xhtml#x">Vārsti</a></li></ol></nav></body></html>',
    'OEBPS/text/a.xhtml':
      '<html xmlns="http://www.w3.org/1999/xhtml"><head><link rel="stylesheet" href="../a.css"/><script>alert(1)</script></head><body><h1>Spiediens</h1><p onclick="alert(1)">Spēks uz laukumu.</p><img src="../a.png" alt="Manometrs"/><img src="https://example.com/x.png"/></body></html>',
    'OEBPS/text/b.xhtml':
      '<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Vārsti</h1><script>alert(1)</script></body></html>',
    'OEBPS/a.css': '@import "x.css"; h1 { color: rgb(200, 0, 0); background: url(a.png) }',
    'OEBPS/a.png': png(20, 20),
  });

export const docx = () =>
  zip({
    '[Content_Types].xml': types(['/word/document.xml', 'wordprocessingml.document.main']),
    '_rels/.rels': relations(['r1', 'officeDocument', 'word/document.xml']),
    'word/_rels/document.xml.rels': relations(['r1', 'hyperlink', 'javascript:alert(1)']),
    'word/document.xml': `<w:document xmlns:w="${OFFICE}/wordprocessingml/2006/main" xmlns:r="${RELATIONS}"><w:body><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Darba uzdevums</w:t></w:r></w:p><w:p><w:hyperlink r:id="r1"><w:r><w:t>saite</w:t></w:r></w:hyperlink></w:p></w:body></w:document>`,
  });

export const xlsx = () => {
  const sheet = (rows: string) =>
    `<worksheet xmlns="${OFFICE}/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`;
  return zip({
    '[Content_Types].xml': types(
      ['/xl/workbook.xml', 'spreadsheetml.sheet.main'],
      ['/xl/worksheets/sheet1.xml', 'spreadsheetml.worksheet'],
      ['/xl/worksheets/sheet2.xml', 'spreadsheetml.worksheet'],
    ),
    '_rels/.rels': relations(['r1', 'officeDocument', 'xl/workbook.xml']),
    'xl/_rels/workbook.xml.rels': relations(
      ['r1', 'worksheet', 'worksheets/sheet1.xml'],
      ['r2', 'worksheet', 'worksheets/sheet2.xml'],
    ),
    'xl/workbook.xml': `<workbook xmlns="${OFFICE}/spreadsheetml/2006/main" xmlns:r="${RELATIONS}"><sheets><sheet name="Mērījumi" sheetId="1" r:id="r1"/><sheet name="Otra" sheetId="2" r:id="r2"/></sheets></workbook>`,
    'xl/worksheets/sheet1.xml': sheet(
      '<row r="1"><c r="A1" t="inlineStr"><is><t>Kp</t></is></c><c r="B1"><v>1.5</v></c></row>',
    ),
    'xl/worksheets/sheet2.xml': sheet(
      '<row r="1"><c r="A1" t="inlineStr"><is><t>Cita lapa</t></is></c></row>',
    ),
  });
};

export const pptx = () => {
  const draw = `xmlns:a="${OFFICE}/drawingml/2006/main" xmlns:r="${RELATIONS}" xmlns:p="${OFFICE}/presentationml/2006/main"`;
  const slide = (text: string, extra = '') =>
    `<p:sld ${draw}><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody>${extra}</p:sld>`;
  return zip({
    'ppt/presentation.xml': `<p:presentation ${draw}><p:sldIdLst><p:sldId id="1" r:id="r2"/><p:sldId id="2" r:id="r1"/></p:sldIdLst></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': relations(
      ['r1', 'slide', 'slides/slide1.xml'],
      ['r2', 'slide', 'slides/slide2.xml'],
    ),
    'ppt/slides/slide1.xml': slide('Otrais pēc kārtas'),
    'ppt/slides/slide2.xml': slide('Pirmais pēc kārtas', '<a:blip r:embed="i1"/>'),
    'ppt/slides/_rels/slide2.xml.rels': relations(['i1', 'image', '../media/a.png']),
    'ppt/media/a.png': png(20, 20),
  });
};

export const pdf = () =>
  Buffer.from(`%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj
trailer<</Root 1 0 R>>
%%EOF`);

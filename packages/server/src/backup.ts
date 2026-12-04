// A consistent copy of the database of a running server: node packages/server/src/backup.ts
// The files of the sources never change, so they can be copied as they are.
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';

const folder = process.env['HERON_DATA'];
if (!folder) throw new Error('HERON_DATA is not set');

const target = join(folder, 'heron-backup.db');
const source = new DatabaseSync(join(folder, 'heron.db'));
await backup(source, target);
source.close();

const copy = new DatabaseSync(target);
const result = copy.prepare('PRAGMA integrity_check').get();
copy.close();
if (result?.['integrity_check'] !== 'ok') throw new Error('The copy is damaged');
console.log(target);

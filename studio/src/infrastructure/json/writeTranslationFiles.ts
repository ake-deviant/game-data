import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

async function replace(path: string, value: string) {
  const temp = path + '.' + randomUUID() + '.tmp';
  await mkdir(dirname(path), { recursive: true });
  try {
    await writeFile(temp, value, { flag: 'wx' });
    await rename(temp, path);
  } finally { await rm(temp, { force: true }); }
}

// Prepare every change before touching the destination. The caller puts the manifest last.
export async function writeTranslationFiles(files: Map<string, unknown>) {
  const edits: { path: string; before?: string; after: string }[] = [];
  for (const [path, value] of files) {
    const after = JSON.stringify(value, null, 2) + '\n';
    const before = await readFile(path, 'utf8').catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
      return undefined;
    });
    if (before?.replaceAll('\r\n', '\n') !== after) edits.push({ path, before, after });
  }
  const done: typeof edits = [];
  try {
    for (const edit of edits) {
      await replace(edit.path, edit.after);
      done.push(edit);
    }
  } catch (error) {
    const failures: unknown[] = [error];
    for (const { path, before } of done.reverse()) {
      try {
        if (before === undefined) await rm(path, { force: true });
        else await replace(path, before);
      } catch (err) { failures.push(err); }
    }
    if (failures.length > 1) throw new AggregateError(failures, 'Restauration incomplète du catalogue.');
    throw error;
  }
}

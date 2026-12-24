// Kho file bài nộp khi chạy trên máy: thư mục .local/tep (đổi bằng MODEL_FILES_DIR), bọc lại cho giống API của Cloudflare R2 (put / get / delete) — binding MODEL_FILES.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export function openFiles(dir = process.env.MODEL_FILES_DIR || fileURLToPath(new URL('./.local/tep', import.meta.url))) {
  const base = resolve(dir);
  const pathOf = key => {
    if (!/^[a-z0-9][a-z0-9/._-]{0,200}$/.test(key) || key.includes('..')) throw new Error('Khoá file không hợp lệ');
    const file = resolve(join(base, key));
    if (!file.startsWith(base + sep)) throw new Error('Khoá file không hợp lệ');
    return file;
  };
  return {
    async put(key, body) {
      const file = pathOf(key);
      await mkdir(dirname(file), { recursive: true });
      const bytes = body instanceof Uint8Array ? body : new Uint8Array(await new Response(body).arrayBuffer());
      await writeFile(file, bytes);
      return { key, size: bytes.byteLength };
    },
    async get(key) {
      try {
        const bytes = await readFile(pathOf(key));
        return { key, size: bytes.byteLength, body: new Blob([bytes]).stream(), arrayBuffer: async () => bytes.buffer };
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async delete(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) await rm(pathOf(key), { force: true });
    },
  };
}

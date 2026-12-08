import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Only browser assets and a capability flag belong in the public output.
export async function build(output, configured) {
  await cp(new URL('./CrisisSense/dist/', import.meta.url), output, { recursive: true });
  const path = join(output, 'index.html');
  const html = await readFile(path, 'utf8');
  if (configured) {
    await writeFile(path, html.replace('</head>', '<meta name="triage-api" content="enabled"></head>'));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await build('public', Boolean(process.env.GEMINI_API_KEY?.trim()));
}

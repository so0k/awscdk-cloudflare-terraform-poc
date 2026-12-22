import { createHash } from 'node:crypto';
import { buildSync } from 'esbuild';

/** One file of runtime code, bundled at synth, for the places that take code as text. */
export function bundle(entry: string, options: { format: 'esm' | 'cjs'; platform: 'browser' | 'node' }): { code: string; sha256: string } {
  const built = buildSync({
    entryPoints: [entry], bundle: true, write: false, target: 'es2022', charset: 'utf8', ...options,
    supported: { 'template-literal': false }, // "${" in a string of the configuration would be a Terraform expression
  });
  const code = built.outputFiles[0].text;
  if (/[$%]\{/.test(code)) throw new Error(`${entry}: the bundle contains a Terraform expression`);
  return { code, sha256: createHash('sha256').update(code).digest('hex') };
}

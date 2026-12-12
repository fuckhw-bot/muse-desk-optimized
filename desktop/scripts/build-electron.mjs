import * as esbuild from 'esbuild';

async function main() {
  await Promise.all([
    esbuild.build({
      entryPoints: ['electron/main.ts'],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node20',
      outfile: 'dist-electron/main.js',
      external: ['electron', 'electron-updater'],
      sourcemap: true,
    }),
    esbuild.build({
      entryPoints: ['electron/profileHookPreload.ts'],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node20',
      outfile: 'dist-electron/profileHookPreload.js',
      external: ['electron'],
      sourcemap: true,
    }),
    esbuild.build({
      entryPoints: ['electron/passkeyGuardPreload.ts'],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node20',
      outfile: 'dist-electron/passkeyGuardPreload.js',
      external: ['electron'],
      sourcemap: true,
    }),
    esbuild.build({
      entryPoints: ['electron/preload.ts'],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node20',
      outfile: 'dist-electron/preload.js',
      external: ['electron'],
      sourcemap: true,
    }),
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

// electron-builder afterSign hook (macOS only).
//
// Why: ad-hoc signing (identity "-") of a *universal* Electron build
// can leave the merged .app with a signature that fails verification
// (per-arch apps are signed, then @electron/universal merges them),
// which broke the v1.8.8 macOS CI verify step and kept
// dmg/zip/latest-mac.yml out of the Release. Re-signing the final
// merged app ad-hoc here — afterSign runs after packing/signing and
// before dmg/zip creation — gives ShipIt (electron-updater) a valid
// signature to validate against, without an Apple Developer cert.
//
// Designated requirement: a plain ad-hoc signature gets a
// cdhash-based designated requirement, which changes every build, so
// ShipIt rejects the NEXT build's update ("code signature did not
// pass validation") and in-app update can never work twice. Signing
// the main app with an identifier-based designated requirement makes
// every future ad-hoc build satisfy the installed app's requirement,
// so click-to-update keeps working without a Developer ID cert.
// (One manual dmg install is still needed to move from a cdhash-DR
// build such as <=1.8.8 to the first identifier-DR build.)
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

exports.default = async function afterSign(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appName = `${context.packager.appInfo.productFilename}.app`;
  const appPath = path.join(context.appOutDir, appName);
  if (!fs.existsSync(appPath)) {
    console.warn(`[after-sign] app not found, skipping: ${appPath}`);
    return;
  }
  const pkg = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')
  );
  const bundleId = pkg.build && pkg.build.appId;
  if (!bundleId) throw new Error('[after-sign] build.appId missing in package.json');

  console.log(`[after-sign] ad-hoc re-signing ${appPath} (id ${bundleId})`);
  // 1) Deep ad-hoc sign so nested helpers/frameworks are valid.
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], {
    stdio: 'inherit',
  });
  // 2) Re-sign ONLY the main app (no --deep: helpers keep their own
  //    identifiers/signatures) with a stable designated requirement.
  execFileSync(
    'codesign',
    [
      '--force',
      '--sign', '-',
      `-r=designated => identifier "${bundleId}"`,
      appPath,
    ],
    { stdio: 'inherit' }
  );
  // Verify without --strict: strict rejects some Electron bundle
  // layouts even when the signature itself is valid for ShipIt.
  execFileSync('codesign', ['--verify', '--deep', '--verbose=2', appPath], {
    stdio: 'inherit',
  });
  // Fail the build if the designated requirement is not the stable
  // identifier form (a cdhash DR would silently break auto-update).
  const dr = execFileSync('codesign', ['-d', '-r-', appPath], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  console.log(`[after-sign] designated requirement: ${dr.trim()}`);
  if (!dr.includes(`identifier "${bundleId}"`) || /cdhash/i.test(dr)) {
    throw new Error(`[after-sign] unexpected designated requirement: ${dr}`);
  }
};

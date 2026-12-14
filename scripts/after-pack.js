// electron-builder afterPack hook: puts the Cineora icon and version details on the
// Windows .exe. electron-builder would normally do this itself, but its bundled tools
// can't be extracted on Windows without symlink rights, so build.win.signAndEditExecutable
// is off and this does the same edit with the standalone rcedit package.
const path = require('path');
const rcedit = require('rcedit');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const { appInfo } = context.packager;
  const { productFilename } = appInfo;
  const exe = path.join(context.appOutDir, `${productFilename}.exe`);
  await rcedit(exe, {
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    'file-version': appInfo.version,
    'product-version': appInfo.version,
    'version-string': {
      ProductName: appInfo.productName,
      FileDescription: appInfo.productName,
      CompanyName: 'Cineora',
      LegalCopyright: `Copyright © ${new Date().getFullYear()} Cineora`,
      OriginalFilename: `${productFilename}.exe`,
    },
  });
  console.log(`  • set icon and version info on ${path.basename(exe)}`);
};

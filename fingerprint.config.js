/**
 * Huella nativa de la app (runtimeVersion «fingerprint» en app.json): decide a qué APK o app de tienda le llega cada
 * actualización publicada con EAS Update. Es el preset «balanced» de Expo más ExpoConfigExtraSection, porque
 * app.config.ts escribe en extra el commit y la fecha de compilación: si contaran, la huella cambiaría en cada commit
 * y ninguna actualización encontraría su app.
 * PackageJsonScriptsAll: los «scripts» de package.json solo sirven para compilar la web y los datos; en el Lote 32
 * cambiar build:vercel obligó a reinstalar el APK sin necesidad. El único con efecto nativo es postinstall
 * (patch-package), y lo que cuenta de él ya entra en la huella: la carpeta patches/.
 * GitIgnore: .gitignore solo lista carpetas de datos y de compilación (la app usa CNG, no hay android/ ni ios/); en el
 * Lote 283 añadir la línea public/sermones/ cambió la huella y obligó a reinstalar el APK sin nada nativo nuevo.
 * @type {import('expo/fingerprint').Config}
 */
module.exports = {
  sourceSkips: [
    'PackageJsonScriptsAll',
    'ExpoConfigVersions',
    'ExpoConfigRuntimeVersionIfString',
    'EasJson',
    'Easignore',
    'AutolinkingConfigPaths',
    'ExpoConfigExtraSection',
    'GitIgnore',
  ],
};

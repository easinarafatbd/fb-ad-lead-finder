// Signs release builds with the app's permanent key (so every new version installs over the old one).
// The key and its password live outside the repo: ~/android/keys/bdmap-release.properties (or $BDMAP_SIGNING).
// Without that file the build falls back to the debug key, so anyone can still build and test.
const { withAppBuildGradle } = require('@expo/config-plugins');

const LOAD = `
def bdmapSigning = new Properties()
def bdmapSigningFile = file(System.getenv("BDMAP_SIGNING") ?: "\${System.getProperty('user.home')}/android/keys/bdmap-release.properties")
if (bdmapSigningFile.exists()) { bdmapSigningFile.withInputStream { bdmapSigning.load(it) } }
`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    let g = c.modResults.contents;
    if (g.includes('bdmapSigning')) return c;
    g = g.replace(/\nandroid \{/, `${LOAD}\nandroid {`);
    g = g.replace(
      /signingConfigs \{\n(\s*)debug \{/,
      (m, sp) => `signingConfigs {\n${sp}release {\n${sp}    if (bdmapSigning['BDMAP_STORE_FILE']) {\n${sp}        storeFile file(bdmapSigning['BDMAP_STORE_FILE'])\n${sp}        storePassword bdmapSigning['BDMAP_STORE_PASSWORD']\n${sp}        keyAlias bdmapSigning['BDMAP_KEY_ALIAS']\n${sp}        keyPassword bdmapSigning['BDMAP_KEY_PASSWORD']\n${sp}    }\n${sp}}\n${sp}debug {`,
    );
    // the release build type: our key when it's there
    g = g.replace(/(release \{[^}]*?)signingConfig signingConfigs\.debug/, `$1signingConfig bdmapSigning['BDMAP_STORE_FILE'] ? signingConfigs.release : signingConfigs.debug`);
    c.modResults.contents = g;
    return c;
  });
};

// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const diseno = require('./eslint.diseno.js');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'video/*'],
  },
  // Design system: avisa de botones hechos a mano y Switch nativo (CI lo frena con npm run diseno).
  diseno.config,
]);

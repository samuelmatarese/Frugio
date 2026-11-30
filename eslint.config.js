// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Edge functions run on Deno and are checked by the Supabase CLI, not by the app tooling.
    ignores: ['dist/*', 'supabase/functions/*', 'android/*', 'ios/*', 'showcase/*'],
  },
]);

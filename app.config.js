// Extends app.json. For the GitHub Pages build, EXPO_BASE_URL serves the web app from a sub-path
// (e.g. /Frugio/app); without it nothing changes, so local development and native builds stay as before.
module.exports = ({ config }) => {
  const baseUrl = process.env.EXPO_BASE_URL;
  if (!baseUrl) return config;
  return {
    ...config,
    experiments: { ...config.experiments, baseUrl },
    web: { ...config.web, output: 'single' },
  };
};

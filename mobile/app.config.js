const { expo } = require("./app.json");

module.exports = () => ({
  ...expo,
  android: {
    ...expo.android,
    // EAS file env vars expose uploaded files as paths; local builds use the ignored file.
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON || "./google-services.json",
  },
});

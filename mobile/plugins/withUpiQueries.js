const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Adds Android 11+ (API 30+) package visibility <queries> for `upi://` deep links
 * so Linking.canOpenURL / Linking.openURL can launch installed UPI apps (GPay, PhonePe, Paytm, BHIM).
 */
module.exports = function withUpiQueries(config) {
  return withAndroidManifest(config, (manifestConfig) => {
    const manifest = manifestConfig.modResults.manifest;
    if (!Array.isArray(manifest.queries)) {
      manifest.queries = [];
    }

    let queryEntry = manifest.queries[0];
    if (!queryEntry) {
      queryEntry = {};
      manifest.queries.push(queryEntry);
    }

    if (!Array.isArray(queryEntry.intent)) {
      queryEntry.intent = [];
    }

    const alreadyRegistered = queryEntry.intent.some((intent) => {
      const hasView = intent.action?.some(
        (act) => act.$?.['android:name'] === 'android.intent.action.VIEW'
      );
      const hasUpiScheme = intent.data?.some(
        (d) => d.$?.['android:scheme'] === 'upi'
      );
      return Boolean(hasView && hasUpiScheme);
    });

    if (!alreadyRegistered) {
      queryEntry.intent.push({
        action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
        data: [{ $: { 'android:scheme': 'upi' } }],
      });
    }

    return manifestConfig;
  });
};

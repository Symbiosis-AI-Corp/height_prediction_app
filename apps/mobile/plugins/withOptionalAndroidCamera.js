const { withAndroidManifest } = require("expo/config-plugins");

module.exports = function withOptionalAndroidCamera(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const features = manifest["uses-feature"] ??= [];

    // Google Play infers a rear camera and autofocus from the CAMERA permission.
    for (const name of ["android.hardware.camera", "android.hardware.camera.autofocus"]) {
      const feature = features.find((entry) => entry.$["android:name"] === name);
      if (feature) {
        feature.$["android:required"] = "false";
      } else {
        features.push({ $: { "android:name": name, "android:required": "false" } });
      }
    }

    return config;
  });
};

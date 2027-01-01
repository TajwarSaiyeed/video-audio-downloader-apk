const fs = require('node:fs');
const path = require('node:path');
const {
  AndroidConfig,
  withAndroidManifest,
  withAndroidStyles,
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
  withProjectBuildGradle,
} = require('expo/config-plugins');

const STYLE_NAME = 'AppTextViewStyle';
const PARENT_STYLE = '@android:style/Widget.Material.TextView';

const V35_XML = `<resources>
  <style name="${STYLE_NAME}" parent="${PARENT_STYLE}">
    <item name="android:useBoundsForWidth">false</item>
    <item name="android:shiftDrawingOffsetForStartOverhang">false</item>
  </style>
</resources>
`;

/**
 * Configures Android for on-device yt-dlp + FFmpeg execution (youtubedl-android)
 * and registers VidSave as a native Android Share target for plain-text URLs.
 */
function withYtDlpAndroid(config) {
  // 1. AndroidManifest: ACTION_SEND text/plain share target + legacy external storage flag
  // Note: AGP 9 / Gradle 9 forbids setting android:extractNativeLibs="true" in AndroidManifest.xml;
  // it is handled cleanly via jniLibs.useLegacyPackaging = true in app/build.gradle below.
  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    delete app.$['android:extractNativeLibs'];
    app.$['android:requestLegacyExternalStorage'] = 'true';

    const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    mainActivity['intent-filter'] = mainActivity['intent-filter'] || [];

    const hasSendFilter = mainActivity['intent-filter'].some((filter) =>
      (filter.action || []).some((a) => a.$?.['android:name'] === 'android.intent.action.SEND')
    );

    if (!hasSendFilter) {
      mainActivity['intent-filter'].push({
        action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [{ $: { 'android:mimeType': 'text/plain' } }],
      });
    }

    return mod;
  });

  // 2. gradle.properties: enable Expo SDK 58 legacy jniLibs packaging (required by youtubedl-android
  // so libpython.zip.so & libffmpeg.zip.so extract to nativeLibraryDir AND compresses all .so files)
  // plus JS bundle compression to shrink the release APK.
  config = withGradleProperties(config, (mod) => {
    const desired = [
      { key: 'expo.useLegacyPackaging', value: 'true' },
      { key: 'android.enableBundleCompression', value: 'true' },
    ];
    for (const { key, value } of desired) {
      const existing = mod.modResults.find((item) => item.type === 'property' && item.key === key);
      if (existing) {
        existing.value = value;
      } else {
        mod.modResults.push({ type: 'property', key, value });
      }
    }
    return mod;
  });

  // 3. app/build.gradle: ensure legacy jniLibs packaging defaults to true even if properties drift
  config = withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;
    if (contents.includes("findProperty('expo.useLegacyPackaging') ?: 'false'")) {
      contents = contents.replace(
        "findProperty('expo.useLegacyPackaging') ?: 'false'",
        "findProperty('expo.useLegacyPackaging') ?: 'true'"
      );
    } else if (!contents.includes('useLegacyPackaging')) {
      const legacyBlock = `
    packaging {
        jniLibs {
            useLegacyPackaging = true
        }
    }
`;
      contents = contents.replace(/android\s*\{/, (match) => `${match}${legacyBlock}`);
    }
    mod.modResults.contents = contents;
    return mod;
  });

  // 3. project build.gradle: ensure jitpack repository is available alongside mavenCentral
  config = withProjectBuildGradle(config, (mod) => {
    const contents = mod.modResults.contents;
    if (!contents.includes('https://jitpack.io')) {
      mod.modResults.contents = contents.replace(
        /mavenCentral\(\)/g,
        "mavenCentral()\n        maven { url 'https://jitpack.io' }"
      );
    }
    return mod;
  });

  // 4. Android 15 (API 35) text bounds overhang fix (matching siraatul-mustaqim-app)
  config = withAndroidStyles(config, (mod) => {
    mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:textViewStyle',
      value: `@style/${STYLE_NAME}`,
    });

    const styles = mod.modResults.resources.style || [];
    if (!styles.some((s) => s.$?.name === STYLE_NAME)) {
      styles.push({ $: { name: STYLE_NAME, parent: PARENT_STYLE } });
      mod.modResults.resources.style = styles;
    }
    return mod;
  });

  return withDangerousMod(config, [
    'android',
    (mod) => {
      const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/values-v35');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'text_view_style.xml'), V35_XML, 'utf8');
      return mod;
    },
  ]);
}

module.exports = withYtDlpAndroid;

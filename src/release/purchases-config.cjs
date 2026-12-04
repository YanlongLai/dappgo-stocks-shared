/**
 * Purchase release gate, shared by every app (Metro config and the Xcode Cloud pre-build call it).
 * A store build must carry the real RevenueCat public SDK keys: appl_… (iOS) and goog_… (Android).
 * RevenueCat Test Store keys (test_…) and placeholders are refused. Plain CommonJS: runs in Node without a build.
 */
const VARIABLES = {
  ios: ['EXPO_PUBLIC_REVENUECAT_IOS_API_KEY', /^appl_[A-Za-z0-9]+$/],
  android: ['EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY', /^goog_[A-Za-z0-9]+$/],
};

// SDK keys are public client configuration, never Apple/Google service credentials.
// Do not print their values, including when validation fails.
function assertPurchasesConfig(env, platform = 'all') {
  const platforms = platform === 'all' ? Object.keys(VARIABLES) : [platform];
  for (const target of platforms) {
    if (!VARIABLES[target]) throw new Error('Unsupported purchases platform');
    const [name, pattern] = VARIABLES[target];
    if (!pattern.test(env[name] || '') || /placeholder|example|your[_-]?key/i.test(env[name])) {
      throw new Error(`Purchase release gate: ${name} must contain the existing ${target} public SDK key. Test Store keys are not valid for store releases.`);
    }
  }
}

function assertNativeReleasePurchases(env) {
  if (env.DAPPGO_BUILD_TARGET === 'web') return;
  if (env.EXPO_PUBLIC_ADS_MODE === 'production' || env.EXPO_PUBLIC_ADS_BUILD_PROFILE === 'production' || env.EAS_BUILD_PROFILE === 'production') {
    assertPurchasesConfig(env);
  }
}

if (require.main === module) {
  try {
    assertPurchasesConfig(process.env, process.argv[2] || 'all');
    console.log('Purchase release gate passed.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { assertPurchasesConfig, assertNativeReleasePurchases };

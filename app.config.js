module.exports = ({ config }) => ({
  ...config,
  // Root-domain builds by default; subpath previews can opt in.
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_WEB_BASE_URL ?? '' },
  plugins: [
    ...config.plugins,
    ...(process.env.GOOGLE_IOS_URL_SCHEME
      ? [['@react-native-google-signin/google-signin', { iosUrlScheme: process.env.GOOGLE_IOS_URL_SCHEME }]]
      : []),
  ],
});

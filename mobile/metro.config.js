const path = require('path');

const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname, { isCSSEnabled: true });
const appNodeModules = path.resolve(__dirname, 'node_modules');
const forcedPackageEntries = {
  '@react-navigation/native': require.resolve('@react-navigation/native', {
    paths: [appNodeModules],
  }),
  'expo-linking': require.resolve('expo-linking', {
    paths: [appNodeModules],
  }),
};
const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const forcedEntry = forcedPackageEntries[moduleName];
  if (forcedEntry) {
    return {
      filePath: forcedEntry,
      type: 'sourceFile',
    };
  }

  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: './src/global.css' });

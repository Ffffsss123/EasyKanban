module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/?(*.)+(test).ts?(x)'],
  setupFiles: ['<rootDir>/src/test-utils/setup-env.js'],
  watchman: false,
  moduleNameMapper: {
    '^@clerk/clerk-expo$': '<rootDir>/src/test-utils/mocks/clerk-expo.js',
    '^@clerk/clerk-expo/token-cache$': '<rootDir>/src/test-utils/mocks/clerk-token-cache.js',
    '^@/global\\.css$': '<rootDir>/src/test-utils/mocks/style.js',
    '^@/(.*)$': '<rootDir>/src/$1',
    '^.+\\.css$': '<rootDir>/src/test-utils/mocks/style.js',
    '^expo-notifications$': '<rootDir>/src/test-utils/mocks/expo-notifications.js',
    '^expo-secure-store$': '<rootDir>/src/test-utils/mocks/expo-secure-store.js',
    '^expo/virtual/env$': '<rootDir>/src/test-utils/mocks/expo-virtual-env.js',
    '^react-native-gesture-handler$': '<rootDir>/src/test-utils/mocks/react-native-gesture-handler.js',
    '^react-native-safe-area-context$': '<rootDir>/src/test-utils/mocks/react-native-safe-area-context.js',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(?:((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|nativewind|react-native-css-interop|react-native-safe-area-context))',
  ],
};

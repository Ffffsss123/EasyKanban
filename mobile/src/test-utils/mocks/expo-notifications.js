/* global jest */

const listeners = [];

module.exports = {
  AndroidImportance: {
    DEFAULT: 3,
    HIGH: 4,
  },
  addNotificationResponseReceivedListener: jest.fn((listener) => {
    listeners.push(listener);
    return {
      remove: jest.fn(),
    };
  }),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  clearLastNotificationResponse: jest.fn(),
  clearLastNotificationResponseAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ status: "denied" })),
  getExpoPushTokenAsync: jest.fn(async () => ({
    data: "ExponentPushToken[test]",
  })),
  requestPermissionsAsync: jest.fn(async () => ({ status: "granted" })),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  setNotificationHandler: jest.fn(),
  __listeners: listeners,
};

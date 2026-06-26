const React = require('react');
const { Pressable, TouchableOpacity, View } = require('react-native');

function createGesture() {
  const gesture = {
    enabled: () => gesture,
    activateAfterLongPress: () => gesture,
    onStart: () => gesture,
    onUpdate: () => gesture,
    onEnd: () => gesture,
    onFinalize: () => gesture,
  };
  return gesture;
}

module.exports = {
  GestureHandlerRootView: ({ children, ...props }) => React.createElement(View, props, children),
  Pressable,
  TouchableOpacity,
  GestureDetector: ({ children, ...props }) => React.createElement(View, props, children),
  Gesture: {
    Pan: createGesture,
    Tap: createGesture,
    Race: createGesture,
  },
};

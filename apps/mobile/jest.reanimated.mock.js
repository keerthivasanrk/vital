const React = require("react");
const { FlatList, Image, ScrollView, Text, View } = require("react-native");

const noop = () => {};
const identity = (value) => value;

function makeMutable(initial) {
  let current = initial;
  return {
    _isReanimatedSharedValue: true,
    get value() {
      return current;
    },
    set value(next) {
      current = next;
    },
    get: () => current,
    set: (next) => {
      current = typeof next === "function" ? next(current) : next;
    },
  };
}

function makeLayoutBuilder() {
  const builder = {
    duration: () => builder,
    delay: () => builder,
    springify: () => builder,
    damping: () => builder,
    stiffness: () => builder,
    mass: () => builder,
    easing: () => builder,
    reduceMotion: () => builder,
    withCallback: () => builder,
    build: () => () => ({ initialValues: {}, animations: {} }),
  };
  return builder;
}

const Extrapolation = { EXTEND: "extend", CLAMP: "clamp", IDENTITY: "identity" };
const ReduceMotion = { System: "system", Always: "always", Never: "never" };

function interpolate(value, inputRange, outputRange, extrapolation) {
  if (!inputRange.length || inputRange.length !== outputRange.length) {
    return outputRange[0] ?? 0;
  }
  const mode =
    typeof extrapolation === "string"
      ? extrapolation
      : extrapolation?.extrapolateLeft ?? "extend";
  if (value <= inputRange[0] && mode === "clamp") {
    return outputRange[0];
  }
  const last = inputRange.length - 1;
  if (value >= inputRange[last] && mode === "clamp") {
    return outputRange[last];
  }
  for (let i = 0; i < last; i += 1) {
    const x0 = inputRange[i];
    const x1 = inputRange[i + 1];
    if (value <= x1 || i === last - 1) {
      const span = x1 - x0;
      const t = span === 0 ? 0 : (value - x0) / span;
      const bounded = mode === "clamp" ? Math.max(0, Math.min(1, t)) : t;
      return outputRange[i] + bounded * (outputRange[i + 1] - outputRange[i]);
    }
  }
  return outputRange[last];
}

const Easing = {
  linear: identity,
  ease: identity,
  quad: (t) => t * t,
  cubic: (t) => t * t * t,
  sin: identity,
  circle: identity,
  exp: identity,
  elastic: () => identity,
  back: () => identity,
  bounce: identity,
  poly: () => identity,
  bezier: () => ({ factory: identity }),
  in: identity,
  out: identity,
  inOut: identity,
  steps: () => identity,
};

function createAnimatedComponent(Component) {
  const AnimatedComponent = React.forwardRef((props, ref) =>
    React.createElement(Component, { ...props, ref })
  );
  AnimatedComponent.displayName = `Animated(${
    Component.displayName || Component.name || "Component"
  })`;
  return AnimatedComponent;
}

const withAnim = (toValue, _config, callback) => {
  if (typeof callback === "function") callback(true);
  return toValue;
};

module.exports = {
  __esModule: true,
  default: { View, Text, ScrollView, Image, FlatList, createAnimatedComponent },
  createAnimatedComponent,
  useSharedValue: (init) => {
    const ref = React.useRef(null);
    if (!ref.current) ref.current = makeMutable(init);
    return ref.current;
  },
  useAnimatedStyle: (fn) => fn(),
  useDerivedValue: (fn) => ({
    get value() {
      return fn();
    },
    get: () => fn(),
  }),
  useAnimatedProps: (fn) => fn(),
  useAnimatedScrollHandler: (handlers) => (event) => {
    const payload = event?.nativeEvent ?? event;
    if (typeof handlers === "function") {
      handlers(payload);
    } else if (handlers && typeof handlers.onScroll === "function") {
      handlers.onScroll(payload);
    }
  },
  useAnimatedReaction: noop,
  useAnimatedRef: () => ({ current: null }),
  useReducedMotion: () => false,
  useScrollOffset: () => makeMutable(0),
  useScrollViewOffset: () => makeMutable(0),
  useEvent: (callback) => (event) => {
    if (typeof callback === "function") {
      return callback(event);
    }
    return undefined;
  },
  useHandler: () => {
    const ref = React.useRef(null);
    if (!ref.current) {
      ref.current = { doDependenciesDiffer: false, context: {} };
    }
    return ref.current;
  },
  useComposedEventHandler: (handlers) => (event) => {
    if (!Array.isArray(handlers)) return;
    for (const handler of handlers) {
      if (typeof handler === "function") {
        handler(event);
      }
    }
  },
  isSharedValue: (value) =>
    Boolean(value && typeof value === "object" && "_isReanimatedSharedValue" in value),
  withTiming: withAnim,
  withSpring: withAnim,
  withRepeat: identity,
  withSequence: (...values) => values[values.length - 1] ?? 0,
  withDelay: (_ms, next) => next,
  withDecay: (_cfg, callback) => {
    if (typeof callback === "function") callback(true);
    return 0;
  },
  cancelAnimation: noop,
  runOnJS: identity,
  runOnUI: identity,
  makeMutable,
  configureReanimatedLogger: noop,
  ReanimatedLogLevel: { warn: 1, error: 2 },
  Easing,
  ReduceMotion,
  Extrapolation,
  Extrapolate: Extrapolation,
  interpolate,
  interpolateColor: (_value, _input, outputRange) => outputRange[0] ?? "#000000",
  clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
  FadeIn: makeLayoutBuilder(),
  FadeInDown: makeLayoutBuilder(),
  FadeInUp: makeLayoutBuilder(),
  FadeOut: makeLayoutBuilder(),
  FadeOutDown: makeLayoutBuilder(),
  FadeOutUp: makeLayoutBuilder(),
  LinearTransition: makeLayoutBuilder(),
  Layout: makeLayoutBuilder(),
};

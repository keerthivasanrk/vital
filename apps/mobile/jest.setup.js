/* global jest */

require("react-native-gesture-handler/jestSetup");

jest.mock("react-native-worklets", () =>
  require("react-native-worklets/lib/module/mock")
);

jest.mock("react-native-reanimated", () =>
  require("./jest.reanimated.mock")
);

jest.mock("@sentry/react-native", () => ({
  __esModule: true,
  init: jest.fn(),
  wrap: (component) => component,
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  setUser: jest.fn(),
}));

jest.mock("posthog-react-native", () => {
  class MockPostHog {
    capture = jest.fn();
    identify = jest.fn();
    reset = jest.fn();
    optOut = jest.fn(() => Promise.resolve());
    optIn = jest.fn(() => Promise.resolve());
  }
  return { __esModule: true, default: MockPostHog, PostHog: MockPostHog };
});

jest.mock("@gorhom/bottom-sheet", () =>
  require("@gorhom/bottom-sheet/mock")
);

jest.mock("@shopify/react-native-skia", () => {
  const React = require("react");
  const { View } = require("react-native");
  const createStub = (displayName) => {
    const Stub = ({ children, ...props }) =>
      React.createElement(View, props, children);
    Stub.displayName = displayName;
    return Stub;
  };
  const makePath = () => ({
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    quadTo: jest.fn(),
    cubicTo: jest.fn(),
    addCircle: jest.fn(),
    addArc: jest.fn(),
    addRRect: jest.fn(),
    close: jest.fn(),
    toSVGString: () => "",
  });

  return {
    __esModule: true,
    Canvas: createStub("SkiaCanvas"),
    Group: createStub("SkiaGroup"),
    Path: createStub("SkiaPath"),
    Circle: createStub("SkiaCircle"),
    Rect: createStub("SkiaRect"),
    RoundedRect: createStub("SkiaRoundedRect"),
    Line: createStub("SkiaLine"),
    Oval: createStub("SkiaOval"),
    Fill: createStub("SkiaFill"),
    Mask: createStub("SkiaMask"),
    Blur: createStub("SkiaBlur"),
    BlurMask: createStub("SkiaBlurMask"),
    Shadow: createStub("SkiaShadow"),
    Box: createStub("SkiaBox"),
    BoxShadow: createStub("SkiaBoxShadow"),
    LinearGradient: createStub("SkiaLinearGradient"),
    SweepGradient: createStub("SkiaSweepGradient"),
    RadialGradient: createStub("SkiaRadialGradient"),
    Text: createStub("SkiaText"),
    Image: createStub("SkiaImage"),
    vec: (x = 0, y = 0) => ({ x, y }),
    Skia: {
      Path: {
        Make: makePath,
        MakeFromSVGString: () => makePath(),
      },
      Color: (color) => color,
      Matrix: () => ({}),
    },
    useFont: () => null,
    useFonts: () => null,
    matchFont: () => null,
    useCanvasRef: () => React.useRef(null),
    useCanvasSize: () => ({ ref: React.useRef(null), size: { width: 320, height: 220 } }),
    ImageFormat: { JPEG: 3, PNG: 4, WEBP: 6 },
    useValue: (initial) => ({ current: initial }),
    useSharedValueEffect: jest.fn(),
  };
});

jest.mock("expo-file-system", () => {
  class MockFile {
    constructor(...parts) {
      const joined = parts
        .map((p) => (typeof p === "string" ? p : p && p.uri ? p.uri : ""))
        .filter(Boolean)
        .join("/")
        .replace(/([^:]\/)\/+/g, "$1");
      this.uri = joined.startsWith("file://") ? joined : `file://${joined}`;
      this.exists = false;
    }
    create = jest.fn(() => {
      this.exists = true;
    });
    write = jest.fn(async () => undefined);
    text = jest.fn(async () => "");
    delete = jest.fn(() => {
      this.exists = false;
    });
  }
  class MockDirectory {
    constructor(...parts) {
      this.uri = parts.map((p) => String(p)).join("/");
    }
  }
  return {
    __esModule: true,
    Paths: {
      cache: { uri: "file:///tmp/cache/" },
      document: { uri: "file:///tmp/doc/" },
    },
    File: MockFile,
    Directory: MockDirectory,
  };
});

jest.mock("expo-sharing", () => ({
  __esModule: true,
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-local-authentication", () => ({
  __esModule: true,
  AuthenticationType: {
    FINGERPRINT: 1,
    FACIAL_RECOGNITION: 2,
    IRIS: 3,
  },
  SecurityLevel: {
    NONE: 0,
    SECRET: 1,
    BIOMETRIC_WEAK: 2,
    BIOMETRIC_STRONG: 3,
  },
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
  supportedAuthenticationTypesAsync: jest.fn(async () => [1, 2]),
  getEnrolledLevelAsync: jest.fn(async () => 3),
  authenticateAsync: jest.fn(async () => ({ success: true })),
  cancelAuthenticate: jest.fn(async () => undefined),
}));

jest.mock("expo-notifications", () => ({
  __esModule: true,
  AndroidImportance: { DEFAULT: 3, HIGH: 4, LOW: 2, MIN: 1 },
  SchedulableTriggerInputTypes: {
    TIME_INTERVAL: "timeInterval",
    DATE: "date",
    DAILY: "daily",
    CALENDAR: "calendar",
    WEEKLY: "weekly",
    MONTHLY: "monthly",
    YEARLY: "yearly",
  },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: "undetermined", granted: false })),
  requestPermissionsAsync: jest.fn(async () => ({ status: "granted", granted: true })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: "ExponentPushToken[mock]" })),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async (identifier, actions) => ({ identifier, actions })),
  scheduleNotificationAsync: jest.fn(async () => "notif-mock-id"),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock("lottie-react-native", () => {
  const React = require("react");
  const { View } = require("react-native");
  const LottieViewMock = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({
      play: jest.fn(),
      reset: jest.fn(),
      pause: jest.fn(),
      resume: jest.fn(),
    }));
    return React.createElement(View, props);
  });
  LottieViewMock.displayName = "LottieView";
  return {
    __esModule: true,
    default: LottieViewMock,
  };
});

jest.mock("expo-image", () => {
  const React = require("react");
  const { Image: RNImage, View } = require("react-native");
  const ExpoImage = React.forwardRef((props, ref) =>
    React.createElement(RNImage, { ...props, ref })
  );
  ExpoImage.displayName = "ExpoImage";
  const ExpoImageBackground = React.forwardRef(
    ({ children, ...props }, ref) =>
      React.createElement(View, { ...props, ref }, children)
  );
  ExpoImageBackground.displayName = "ExpoImageBackground";
  return {
    Image: ExpoImage,
    ImageBackground: ExpoImageBackground,
    useImage: () => null,
  };
});

jest.mock("@shopify/flash-list", () => {
  const React = require("react");
  const { FlatList } = require("react-native");
  const FlashList = React.forwardRef((props, ref) =>
    React.createElement(FlatList, { ...props, ref })
  );
  FlashList.displayName = "FlashList";
  return {
    FlashList,
    AnimatedFlashList: FlashList,
    useMappingHelper: () => ({
      getMappingKey: (_item, index) => String(index),
    }),
    useRecyclingState: React.useState,
    useLayoutState: React.useState,
  };
});

jest.mock("expo-blur", () => {
  const React = require("react");
  const { View } = require("react-native");
  const BlurView = React.forwardRef(({ children, ...props }, ref) =>
    React.createElement(View, { ...props, ref }, children)
  );
  BlurView.displayName = "BlurView";
  const BlurTargetView = React.forwardRef(({ children, ...props }, ref) =>
    React.createElement(View, { ...props, ref }, children)
  );
  BlurTargetView.displayName = "BlurTargetView";
  return {
    BlurView,
    BlurTargetView,
  };
});

jest.mock("@expo-google-fonts/plus-jakarta-sans", () => ({
  useFonts: () => [true, null],
  PlusJakartaSans_200ExtraLight: "PlusJakartaSans_200ExtraLight",
  PlusJakartaSans_300Light: "PlusJakartaSans_300Light",
  PlusJakartaSans_400Regular: "PlusJakartaSans_400Regular",
  PlusJakartaSans_500Medium: "PlusJakartaSans_500Medium",
  PlusJakartaSans_600SemiBold: "PlusJakartaSans_600SemiBold",
  PlusJakartaSans_700Bold: "PlusJakartaSans_700Bold",
  PlusJakartaSans_800ExtraBold: "PlusJakartaSans_800ExtraBold",
}));

jest.mock("@expo-google-fonts/inter", () => ({
  useFonts: () => [true, null],
  Inter_400Regular: "Inter_400Regular",
  Inter_500Medium: "Inter_500Medium",
  Inter_600SemiBold: "Inter_600SemiBold",
  Inter_700Bold: "Inter_700Bold",
}));

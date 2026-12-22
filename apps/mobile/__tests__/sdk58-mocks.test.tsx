import React from "react";
import { Text } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { runOnJS } from "react-native-worklets";
import {
  Inter_400Regular,
  useFonts as useInterFonts,
} from "@expo-google-fonts/inter";
import {
  PlusJakartaSans_700Bold,
  useFonts as useJakartaFonts,
} from "@expo-google-fonts/plus-jakarta-sans";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { FlashList } from "@shopify/flash-list";
import { Canvas, Circle, LinearGradient, vec } from "@shopify/react-native-skia";
import { render } from "@testing-library/react-native";
import { BlurView } from "expo-blur";
import { Image as ExpoImage } from "expo-image";
import LottieView from "lottie-react-native";

function Sdk58SurfaceHarness() {
  const [jakartaLoaded] = useJakartaFonts({ PlusJakartaSans_700Bold });
  const [interLoaded] = useInterFonts({ Inter_400Regular });
  const opacity = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const workletChecked = typeof runOnJS(() => "ok") === "function";

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <BottomSheetModalProvider>
        <BlurView intensity={20}>
          <Animated.View style={animatedStyle}>
            <Text testID="fonts-ready">{String(jakartaLoaded && interLoaded)}</Text>
            <Text testID="worklets-ready">{String(workletChecked)}</Text>
            <Canvas style={{ width: 40, height: 40 }}>
              <Circle cx={20} cy={20} r={16}>
                <LinearGradient
                  start={vec(0, 0)}
                  end={vec(40, 40)}
                  colors={["#B8F36B", "#7DCBFF"]}
                />
              </Circle>
            </Canvas>
            <LottieView source={{ uri: "test" }} />
            <ExpoImage
              source={{ uri: "https://example.com/meal.jpg" }}
              style={{ width: 20, height: 20 }}
            />
            <FlashList data={["Aura Row"]} renderItem={({ item }) => <Text>{item}</Text>} />
          </Animated.View>
        </BlurView>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}

describe("SDK 58 Jest mocks", () => {
  it("renders Reanimated, Worklets, GestureHandler, Skia, Lottie, ExpoImage, FlashList, Blur, BottomSheet, and Fonts cleanly", async () => {
    const { getByTestId, getByText } = await render(<Sdk58SurfaceHarness />);
    expect(getByTestId("fonts-ready").props.children).toBe("true");
    expect(getByTestId("worklets-ready").props.children).toBe("true");
    expect(getByText("Aura Row")).toBeTruthy();
  });
});

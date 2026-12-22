import React from "react";
import { Text } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import AccountCentreScreen from "@/app/account-centre";
import DevGalleryScreen from "@/app/dev-gallery";
import {
  FloatingTabBar,
  Modal,
  ToastProvider,
  VitalModal,
  VitalNavBar,
} from "@/src/components/ui";
import { AuthProvider } from "@/src/context/AuthContext";
import { ThemeProvider, useTheme } from "@/src/context/ThemeContext";

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => true,
  }),
  useFocusEffect: () => undefined,
}));

const TEST_SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function setDevFlag(enabled: boolean): void {
  Object.assign(globalThis, { __DEV__: enabled });
}

function ThemeModeProbe() {
  const { palette } = useTheme();
  return <Text testID="theme-palette-mode">{palette.mode}</Text>;
}

function renderGallery(extraNode?: React.ReactNode) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={TEST_SAFE_AREA_METRICS}>
        <ThemeProvider>
          <BottomSheetModalProvider>
            <ToastProvider>
              {extraNode}
              <DevGalleryScreen />
            </ToastProvider>
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Barrel aliases, DevGalleryScreen, and Account Centre __DEV__ entry", () => {
  const originalDev = __DEV__;

  beforeEach(() => {
    jest.clearAllMocks();
    setDevFlag(true);
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
    jest.spyOn(SecureStore, "deleteItemAsync").mockResolvedValue();
  });

  afterEach(() => {
    setDevFlag(originalDev);
    jest.restoreAllMocks();
  });

  it("preserves canonical barrel aliases for FloatingTabBar and Modal", () => {
    expect(FloatingTabBar).toBe(VitalNavBar);
    expect(Modal).toBe(VitalModal);
  });

  it("renders Aura Component Gallery across dark/light switch, 200% scale, overlays, and states", async () => {
    const view = await renderGallery(<ThemeModeProbe />);

    expect(view.getAllByText("Aura Component Gallery").length).toBeGreaterThanOrEqual(1);
    expect(view.getByText("Still open")).toBeTruthy();
    expect(view.getByText("celebration")).toBeTruthy();
    expect(view.getByText("Express Home Session")).toBeTruthy();
    expect(view.getByText("+1,240 XP")).toBeTruthy();

    expect(view.getByTestId("theme-palette-mode").props.children).toBe("dark");
    await fireEvent.press(view.getByLabelText("Light"));
    expect(view.getByTestId("theme-palette-mode").props.children).toBe("light");
    await fireEvent.press(view.getByLabelText("Dark"));
    expect(view.getByTestId("theme-palette-mode").props.children).toBe("dark");

    const specimenBefore = view.getByTestId("gallery-scale-specimen");
    expect(specimenBefore.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontSize: 16 })])
    );
    const scaleSwitch = view.getByTestId("gallery-font200-toggle");
    await fireEvent(scaleSwitch, "valueChange", true);
    expect(view.getByText("Scale 200%")).toBeTruthy();
    expect(view.getByTestId("gallery-scale-specimen").props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontSize: 32 })])
    );

    await fireEvent.press(view.getByLabelText("Trigger Toast"));
    expect(view.getByText("Saved meal to FUEL")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Undo"));
    expect(view.getByText("Toast Undo triggered")).toBeTruthy();

    await fireEvent.press(view.getByLabelText("Open BottomSheet"));
    expect(view.getByText("Aura BottomSheet Preview")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Close"));
    await waitFor(() => {
      expect(view.queryByText("Aura BottomSheet Preview")).toBeNull();
    });

    await fireEvent.press(view.getByLabelText("Open VitalModal"));
    expect(view.getByText("Confirm Blueprint Change")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Close dialog"));
    expect(view.queryByText("Confirm Blueprint Change")).toBeNull();

    await fireEvent.press(view.getByLabelText("Add +25 XP"));
    expect(view.getByText("+1,265 XP")).toBeTruthy();

    await fireEvent.press(view.getByLabelText("Error"));
    expect(view.getByText("Target out of range")).toBeTruthy();
    expect(view.queryByLabelText("VITA AI Base")).toBeNull();
  });

  it("blocks DevGalleryScreen when __DEV__ is false and navigates back on press", async () => {
    setDevFlag(false);
    const view = await renderGallery();

    expect(view.getByText("Available in development builds only")).toBeTruthy();
    expect(view.queryByText("Controls & Overlays")).toBeNull();

    await fireEvent.press(view.getByLabelText("Back"));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it("shows Aura Component Gallery link in Account Centre only when __DEV__ is true", async () => {
    const devView = await render(
      <SafeAreaProvider initialMetrics={TEST_SAFE_AREA_METRICS}>
        <AuthProvider>
          <ThemeProvider>
            <AccountCentreScreen />
          </ThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    );
    await waitFor(() => {
      expect(devView.getByText("Aura Component Gallery")).toBeTruthy();
    });
    await fireEvent.press(devView.getByText("Aura Component Gallery"));
    expect(mockPush).toHaveBeenCalledWith("/dev-gallery");
    await devView.unmount();

    setDevFlag(false);
    const prodView = await render(
      <SafeAreaProvider initialMetrics={TEST_SAFE_AREA_METRICS}>
        <AuthProvider>
          <ThemeProvider>
            <AccountCentreScreen />
          </ThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    );
    await waitFor(() => {
      expect(prodView.getByText("Theme")).toBeTruthy();
    });
    expect(prodView.queryByText("Aura Component Gallery")).toBeNull();
  });
});

import React, { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import * as SecureStore from "expo-secure-store";
import { AccountSettingsSections } from "@/src/components/account/AccountSettingsSections";
import { useAccountCentreState } from "@/src/components/account/useAccountCentreState";
import { AuthProvider } from "@/src/context/AuthContext";
import { ThemeProvider, useTheme } from "@/src/context/ThemeContext";
import {
  setHapticsRuntimeConfig,
  triggerHaptic,
} from "@/src/lib/haptics";
import { vitalClient } from "@/src/lib/api";

function ThemeHarness() {
  const {
    modePreference,
    setModePreference,
    palette,
    reducedMotion,
    setReducedMotionOverride,
    hapticsEnabled,
    setHapticsEnabled,
    hydrateFromAccountSettings,
  } = useTheme();

  return (
    <View>
      <Text testID="mode">{modePreference}</Text>
      <Text testID="palette-mode">{palette.mode}</Text>
      <Text testID="reduced-motion">{String(reducedMotion)}</Text>
      <Text testID="haptics-enabled">{String(hapticsEnabled)}</Text>
      <Pressable testID="set-light" onPress={() => setModePreference("light")} />
      <Pressable testID="set-dark" onPress={() => setModePreference("dark")} />
      <Pressable testID="set-motion-on" onPress={() => setReducedMotionOverride(true)} />
      <Pressable testID="disable-haptics" onPress={() => setHapticsEnabled(false)} />
      <Pressable
        testID="hydrate-light"
        onPress={() =>
          hydrateFromAccountSettings({ themePreference: "light", reducedMotion: true })
        }
      />
      <Pressable
        testID="hydrate-dark"
        onPress={() =>
          hydrateFromAccountSettings({ themePreference: "dark", reducedMotion: false })
        }
      />
    </View>
  );
}

function AccountSyncHarness() {
  const { palette, reducedMotion } = useTheme();
  const state = useAccountCentreState();
  const { loadAccount } = state;

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  return (
    <View>
      <Text testID="synced-mode">{palette.mode}</Text>
      <Text testID="synced-motion">{String(reducedMotion)}</Text>
      <AccountSettingsSections
        themeMode={state.themeMode}
        onSelectThemeMode={state.selectThemeMode}
        reducedMotion={state.reducedMotion}
        onToggleReducedMotion={state.toggleReducedMotion}
        hapticsEnabled={state.hapticsEnabled}
        onToggleHaptics={state.toggleHaptics}
        privateAcct={state.privateAcct}
        onTogglePrivateAcct={jest.fn()}
        leaderboards={state.leaderboards}
        onToggleLeaderboards={jest.fn()}
        twoFA={state.twoFA}
        onToggleTwoFA={jest.fn()}
        activeSessions={state.activeSessions}
        subPlan={state.subPlan}
        healthConsent={state.healthConsent}
        onToggleHealthConsent={jest.fn()}
        onOpenPassword={jest.fn()}
        onLogoutAllSessions={jest.fn()}
        onHealthInfo={jest.fn()}
        onNotificationsInfo={jest.fn()}
        onOpenRefs={jest.fn()}
        onSubscriptionInfo={jest.fn()}
        onExportData={jest.fn()}
        onSignOut={jest.fn()}
        onOpenDeleteConfirm={jest.fn()}
      />
    </View>
  );
}

describe("ThemeContext persistence, haptics gating, and Account Centre sync", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setHapticsRuntimeConfig({ enabled: true, reducedMotion: false });
  });

  it("persists ThemeContext preferences in SecureStore and gates haptics when disabled", async () => {
    const store = new Map<string, string>();
    jest
      .spyOn(SecureStore, "getItemAsync")
      .mockImplementation(async (key) => store.get(key) ?? null);
    jest
      .spyOn(SecureStore, "setItemAsync")
      .mockImplementation(async (key, val) => {
        store.set(key, val);
      });
    const impactSpy = jest.spyOn(Haptics, "impactAsync").mockResolvedValue();

    const first = await render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>
    );

    await fireEvent.press(first.getByTestId("set-light"));
    await fireEvent.press(first.getByTestId("set-motion-on"));
    await fireEvent.press(first.getByTestId("disable-haptics"));

    triggerHaptic("light");
    expect(impactSpy).not.toHaveBeenCalled();
    expect(store.size).toBe(1);
    await first.unmount();

    const second = await render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(second.getByTestId("mode").props.children).toBe("light");
      expect(second.getByTestId("palette-mode").props.children).toBe("light");
      expect(second.getByTestId("reduced-motion").props.children).toBe("true");
      expect(second.getByTestId("haptics-enabled").props.children).toBe("false");
    });

    triggerHaptic("light");
    expect(impactSpy).not.toHaveBeenCalled();
  });

  it("hydrates server preferences on initial fetch without clobbering explicit user overrides", async () => {
    const store = new Map<string, string>();
    jest
      .spyOn(SecureStore, "getItemAsync")
      .mockImplementation(async (key) => store.get(key) ?? null);
    jest
      .spyOn(SecureStore, "setItemAsync")
      .mockImplementation(async (key, val) => {
        store.set(key, val);
      });

    const initialSync = await render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>
    );
    await fireEvent.press(initialSync.getByTestId("hydrate-light"));
    expect(initialSync.getByTestId("mode").props.children).toBe("light");
    expect(initialSync.getByTestId("reduced-motion").props.children).toBe("true");

    await fireEvent.press(initialSync.getByTestId("hydrate-dark"));
    expect(initialSync.getByTestId("mode").props.children).toBe("light");
    await initialSync.unmount();

    store.clear();
    const overrideFirst = await render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>
    );
    await fireEvent.press(overrideFirst.getByTestId("set-dark"));
    await fireEvent.press(overrideFirst.getByTestId("hydrate-light"));
    expect(overrideFirst.getByTestId("mode").props.children).toBe("dark");
  });

  it("syncs Account Centre settings into ThemeContext and renders Haptics Feedback toggle", async () => {
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
    jest.spyOn(vitalClient, "getAccountCentre").mockResolvedValue({
      account: {
        user_id: "u-1",
        email: "athlete@example.com",
        phone: null,
        username: "asha",
        display_name: "Asha",
      },
      settings: {
        default_post_visibility: "friends",
        allow_friend_requests: true,
        show_on_leaderboards: false,
        units_system: "metric",
        is_private_account: false,
        allow_messages_from: "chasers",
        theme_preference: "light",
        two_factor_enabled: false,
        reduced_motion: true,
      },
      security: { active_sessions_count: 1, sessions: [] },
      consents: [],
    });
    jest.spyOn(vitalClient, "getSubscription").mockResolvedValue({
      plan_code: "free",
      price_inr: 0,
      status: "active",
    });
    jest.spyOn(vitalClient, "getScientificReferences").mockResolvedValue({ references: [] });
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([]);

    const impactSpy = jest.spyOn(Haptics, "impactAsync").mockResolvedValue();

    const { getByLabelText, getByTestId } = await render(
      <AuthProvider>
        <ThemeProvider>
          <AccountSyncHarness />
        </ThemeProvider>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(getByTestId("synced-mode").props.children).toBe("light");
      expect(getByTestId("synced-motion").props.children).toBe("true");
    });

    const hapticsSwitch = getByLabelText("Haptics Feedback");
    await fireEvent(hapticsSwitch, "change", { nativeEvent: { value: false } });
    jest.clearAllMocks();
    triggerHaptic("light");
    expect(impactSpy).not.toHaveBeenCalled();
  });
});

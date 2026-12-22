import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render } from "@testing-library/react-native";
import { ActionCard } from "@/src/components/ui/ActionCard";
import { BottomSheet } from "@/src/components/ui/BottomSheet";
import { AuraButtonBase } from "@/src/components/ui/Button";
import { ChatBubble } from "@/src/components/ui/ChatBubble";
import { MediaTile } from "@/src/components/ui/MediaTile";
import { VitalModal } from "@/src/components/ui/Modal";
import { PriceCard } from "@/src/components/ui/PriceCard";
import { ToastBanner } from "@/src/components/ui/Toast";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { ThemeProvider, useTheme } from "@/src/context/ThemeContext";

function renderWithTheme(node: React.ReactElement) {
  return render(<ThemeProvider>{node}</ThemeProvider>);
}

function ButtonInkHarness() {
  const { setModePreference } = useTheme();
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setModePreference("light")}>
        <Text>Switch Light</Text>
      </Pressable>
      <AuraButtonBase variant="ai" label="Aura AI" onPress={jest.fn()} />
      <AuraButtonBase variant="danger" label="Aura Danger" onPress={jest.fn()} />
      <VitalButton variant="ai" label="Vital AI" onPress={jest.fn()} />
      <VitalButton variant="danger" label="Vital Danger" onPress={jest.fn()} />
    </>
  );
}

describe("Stage 2B UI components", () => {
  it("ToastBanner renders action and dismiss controls", async () => {
    const onAction = jest.fn();
    const onDismiss = jest.fn();
    const { getByLabelText, getByText } = await renderWithTheme(
      <ToastBanner tone="success" message="Saved meal log" actionLabel="Undo" onAction={onAction} onDismiss={onDismiss} />
    );
    expect(getByText("Saved meal log")).toBeTruthy();
    await fireEvent.press(getByLabelText("Undo"));
    await fireEvent.press(getByLabelText("Dismiss notification"));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("MediaTile falls back to placeholder when uri missing or errored and blocks press when disabled", async () => {
    const onPress = jest.fn();
    const { getByRole, getByText, rerender } = await renderWithTheme(
      <MediaTile uri={null} placeholderLabel="No meal photo" onPress={onPress} />
    );
    expect(getByText("No meal photo")).toBeTruthy();
    await fireEvent.press(getByText("No meal photo"));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(
      <ThemeProvider>
        <MediaTile uri="https://example.com/broken.jpg" placeholderLabel="Fallback preview" error="Upload failed" />
      </ThemeProvider>
    );
    await fireEvent(getByRole("image"), "error");
    expect(getByText("Fallback preview")).toBeTruthy();
    expect(getByText("Upload failed")).toBeTruthy();

    await rerender(
      <ThemeProvider>
        <MediaTile uri={null} placeholderLabel="Disabled tile" disabled onPress={onPress} />
      </ThemeProvider>
    );
    await fireEvent.press(getByText("Disabled tile"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("ChatBubble shows Verified Coach badge, loading state, citation, and error retry", async () => {
    const onRetry = jest.fn();
    const { getByLabelText, getByText } = await renderWithTheme(
      <ChatBubble
        role="coach"
        message="Keep protein evenly split across meals."
        toolStatus="Checking Fuel targets"
        citationLabel="ICMR-NIN 2024"
        loading={false}
        error="Connection interrupted"
        onRetry={onRetry}
      />
    );
    expect(getByText("Verified Coach")).toBeTruthy();
    expect(getByText("Checking Fuel targets")).toBeTruthy();
    expect(getByText("ICMR-NIN 2024")).toBeTruthy();
    await fireEvent.press(getByLabelText("Retry message"));
    expect(onRetry).toHaveBeenCalledTimes(1);

    const loadingRender = await renderWithTheme(<ChatBubble role="assistant" message="" loading />);
    expect(loadingRender.getByLabelText("Typing")).toBeTruthy();
  });

  it("ActionCard triggers primary, secondary, and dismiss actions unless blocked", async () => {
    const onPrimary = jest.fn();
    const onSecondary = jest.fn();
    const onDismiss = jest.fn();
    const { getByLabelText, rerender } = await renderWithTheme(
      <ActionCard
        category="Train"
        domain="train"
        badgeLabel="Adapted"
        title="Express Home Session"
        description="A 20-minute bodyweight plan fits today."
        primaryLabel="Start Session"
        onPrimary={onPrimary}
        secondaryLabel="Planned Recovery Day"
        onSecondary={onSecondary}
        onDismiss={onDismiss}
      />
    );
    await fireEvent.press(getByLabelText("Start Session"));
    await fireEvent.press(getByLabelText("Planned Recovery Day"));
    await fireEvent.press(getByLabelText("Dismiss"));
    expect(onPrimary).toHaveBeenCalledTimes(1);
    expect(onSecondary).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    await rerender(
      <ThemeProvider>
        <ActionCard
          title="Express Home Session"
          description="Paused while syncing."
          primaryLabel="Start Session"
          onPrimary={onPrimary}
          loading
          error="Offline queue pending"
        />
      </ThemeProvider>
    );
    expect(getByLabelText("Start Session").props.accessibilityState.busy).toBe(true);
    await fireEvent.press(getByLabelText("Start Session"));
    expect(onPrimary).toHaveBeenCalledTimes(1);
  });

  it("PriceCard disables CTA when currentPlan is true and fires onSelect otherwise", async () => {
    const onSelect = jest.fn();
    const { getByLabelText, getByText, rerender } = await renderWithTheme(
      <PriceCard
        tierName="Plus"
        tagline="Expanded nutrition and coach tools"
        priceLabel="₹299"
        billingPeriod="/ month"
        features={["Extended bowl history", "Priority export"]}
        ctaLabel="Select Plus"
        onSelect={onSelect}
      />
    );
    expect(getByText("Extended bowl history")).toBeTruthy();
    await fireEvent.press(getByLabelText("Select Plus"));
    expect(onSelect).toHaveBeenCalledTimes(1);

    await rerender(
      <ThemeProvider>
        <PriceCard
          tierName="Plus"
          tagline="Expanded nutrition and coach tools"
          priceLabel="₹299"
          features={["Extended bowl history"]}
          currentPlan
          ctaLabel="Active Plan"
          onSelect={onSelect}
        />
      </ThemeProvider>
    );
    expect(getByText("Current Plan")).toBeTruthy();
    await fireEvent.press(getByLabelText("Active Plan (Current Plan)"));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("BottomSheet and VitalModal hide when visible=false and close cleanly when visible=true", async () => {
    const onCloseSheet = jest.fn();
    const sheet = await renderWithTheme(
      <BottomSheetModalProvider>
        <BottomSheet visible={false} onClose={onCloseSheet} title="Hidden Sheet">
          <Text>Sheet Body</Text>
        </BottomSheet>
      </BottomSheetModalProvider>
    );
    expect(sheet.queryByText("Sheet Body")).toBeNull();

    await sheet.rerender(
      <ThemeProvider>
        <BottomSheetModalProvider>
          <BottomSheet visible onClose={onCloseSheet} title="Meal Details" error="Sync warning">
            <Text>Sheet Body</Text>
          </BottomSheet>
        </BottomSheetModalProvider>
      </ThemeProvider>
    );
    expect(sheet.getByText("Sheet Body")).toBeTruthy();
    expect(sheet.getByText("Sync warning")).toBeTruthy();
    await fireEvent.press(sheet.getByLabelText("Close"));
    expect(onCloseSheet).toHaveBeenCalledTimes(1);

    const onCloseModal = jest.fn();
    const modal = await renderWithTheme(
      <VitalModal visible onClose={onCloseModal} title="Confirm Plan" footer={<Text>Footer Slot</Text>}>
        <Text>Modal Body</Text>
      </VitalModal>
    );
    expect(modal.getByText("Modal Body")).toBeTruthy();
    expect(modal.getByText("Footer Slot")).toBeTruthy();
    await fireEvent.press(modal.getByLabelText("Close dialog"));
    expect(onCloseModal).toHaveBeenCalledTimes(1);
  });

  it("adapts ai and danger button ink for dark and light contrast", async () => {
    const view = await renderWithTheme(<ButtonInkHarness />);
    for (const label of ["Aura AI", "Aura Danger", "Vital AI", "Vital Danger"]) {
      expect(StyleSheet.flatten(view.getByText(label).props.style).color).toBe("#0A1017");
    }

    await fireEvent.press(view.getByText("Switch Light"));
    for (const label of ["Aura AI", "Aura Danger", "Vital AI", "Vital Danger"]) {
      expect(StyleSheet.flatten(view.getByText(label).props.style).color).toBe("#FFFFFF");
    }
  });
});
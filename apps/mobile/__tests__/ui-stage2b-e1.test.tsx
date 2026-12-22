import React from "react";
import { Pressable, Text } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { Avatar } from "@/src/components/ui/Avatar";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ListRow } from "@/src/components/ui/ListRow";
import { MacroTriple } from "@/src/components/ui/MacroTriple";
import { NumberTicker } from "@/src/components/ui/NumberTicker";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { clampUnit, SvgRingFallback } from "@/src/components/ui/ProgressRingFallback";
import { StatTile } from "@/src/components/ui/StatTile";
import { TimelineItem } from "@/src/components/ui/TimelineItem";
import { ThemeProvider, useTheme } from "@/src/context/ThemeContext";

function renderWithTheme(node: React.ReactElement) {
  return render(<ThemeProvider>{node}</ThemeProvider>);
}

function ReducedMotionTickerHarness({ value }: { readonly value: number }) {
  const { setReducedMotionOverride } = useTheme();
  return (
    <>
      <Pressable onPress={() => setReducedMotionOverride(true)} accessibilityRole="button">
        <Text>Enable Reduced Motion</Text>
      </Pressable>
      <NumberTicker testID="ticker" value={value} prefix="+" suffix=" XP" decimals={1} />
    </>
  );
}

describe("Stage 2B Engineer 1 Aura UI components", () => {
  it("renders ProgressRing and SvgRingFallback with clamped progress values", async () => {
    expect(clampUnit(Number.NaN)).toBe(0);
    expect(clampUnit(-0.4)).toBe(0);
    expect(clampUnit(1.5)).toBe(1);

    const { getByRole, getByText } = await renderWithTheme(
      <>
        <ProgressRing
          testID="ring-main"
          progress={0.75}
          label="75%"
          sublabel="Momentum"
          segments={[
            { key: "fuel", progress: 0.8, colors: ["#B8F36B", "#F59E0B"] },
            { key: "flow", progress: 0.5, colors: ["#4CC9F0", "#3B82F6"] },
          ]}
        />
        <SvgRingFallback
          size={80}
          strokeWidth={8}
          clamped={0.5}
          strokeColor="#B8F36B"
          trackColor="#18232E"
        />
      </>
    );

    const bar = getByRole("progressbar");
    expect(bar.props.accessibilityValue.now).toBe(75);
    expect(getByText("75%")).toBeTruthy();
    expect(getByText("Momentum")).toBeTruthy();
  });

  it("renders EmptyState with VitalSurface array style without type mismatch", async () => {
    const onAction = jest.fn();
    const { getByText } = await renderWithTheme(
      <EmptyState
        testID="empty-card"
        title="Rest Day Scheduled"
        description="Planned recovery counts toward your Momentum."
        actionLabel="View Plan"
        onAction={onAction}
        style={{ marginTop: 8 }}
      />
    );
    expect(getByText("Rest Day Scheduled")).toBeTruthy();
    await fireEvent.press(getByText("View Plan"));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("renders NumberTicker with tabular-nums and updates across normal and reduced motion", async () => {
    const { getByTestId, getByText, rerender } = await renderWithTheme(
      <ReducedMotionTickerHarness value={120} />
    );
    const ticker = getByTestId("ticker");
    expect(getByText("+120.0 XP")).toBeTruthy();
    expect(ticker.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontVariant: ["tabular-nums"] })])
    );

    await rerender(
      <ThemeProvider>
        <ReducedMotionTickerHarness value={245.5} />
      </ThemeProvider>
    );
    expect(getByText("+245.5 XP")).toBeTruthy();

    await fireEvent.press(getByText("Enable Reduced Motion"));
    await rerender(
      <ThemeProvider>
        <ReducedMotionTickerHarness value={300} />
      </ThemeProvider>
    );
    expect(getByText("+300.0 XP")).toBeTruthy();
  });

  it("renders MacroTriple progress bars, loading skeletons, and error alert", async () => {
    const { getAllByRole, getByRole, getByText, queryByText, rerender } = await renderWithTheme(
      <MacroTriple
        testID="macros"
        proteinG={75}
        proteinTargetG={150}
        carbsG={100}
        carbsTargetG={200}
        fatG={30}
        fatTargetG={60}
      />
    );

    const bars = getAllByRole("progressbar");
    expect(bars).toHaveLength(3);
    expect(bars[0].props.accessibilityValue.now).toBe(50);
    expect(getByText("75 g")).toBeTruthy();

    await rerender(
      <ThemeProvider>
        <MacroTriple proteinG={0} carbsG={0} fatG={0} loading />
      </ThemeProvider>
    );
    expect(queryByText("Protein")).toBeNull();

    await rerender(
      <ThemeProvider>
        <MacroTriple proteinG={0} carbsG={0} fatG={0} error="Unable to load macros" />
      </ThemeProvider>
    );
    expect(getByRole("alert")).toBeTruthy();
    expect(getByText("Unable to load macros")).toBeTruthy();
  });

  it("renders StatTile states and gates presses when disabled or loading", async () => {
    const onPress = jest.fn();
    const { getByRole, getByText, rerender } = await renderWithTheme(
      <StatTile
        testID="stat-tile"
        label="Hydration"
        value={1850}
        unit="ml"
        delta="+250 ml today"
        domain="flow"
        onPress={onPress}
      />
    );

    expect(getByText("1,850")).toBeTruthy();
    expect(getByText("ml")).toBeTruthy();
    await fireEvent.press(getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(
      <ThemeProvider>
        <StatTile label="Hydration" value={1850} disabled onPress={onPress} error="Sync delayed" />
      </ThemeProvider>
    );
    expect(getByText("Sync delayed")).toBeTruthy();
    await fireEvent.press(getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("renders TimelineItem overdue status as Still open without PENDING and fires Adapt/Action", async () => {
    const onAdapt = jest.fn();
    const onAction = jest.fn();
    const { getByLabelText, getByText, queryByText, rerender } = await renderWithTheme(
      <TimelineItem
        testID="timeline-overdue"
        title="Afternoon Walk"
        subtitle="20 min outdoor movement"
        timeLabel="15:00"
        domain="train"
        bucket="now"
        status="overdue"
        xp={35}
        actionLabel="Verify"
        onAction={onAction}
        onAdapt={onAdapt}
      />
    );

    expect(getByText("Still open")).toBeTruthy();
    expect(queryByText(/pending/i)).toBeNull();
    await fireEvent.press(getByLabelText("Adapt Afternoon Walk"));
    await fireEvent.press(getByLabelText("Verify Afternoon Walk"));
    expect(onAdapt).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledTimes(1);

    await rerender(
      <ThemeProvider>
        <TimelineItem title="Afternoon Walk" status="done" onAdapt={onAdapt} actionLabel="Verify" onAction={onAction} />
      </ThemeProvider>
    );
    expect(getByText("Done")).toBeTruthy();
  });

  it("renders ListRow with subtitle, trailingText, error, and gated press", async () => {
    const onPress = jest.fn();
    const { getByRole, getByText, rerender } = await renderWithTheme(
      <ListRow
        testID="list-row"
        title="DPDP Data Export"
        subtitle="Download your health record"
        trailingText="Ready"
        showChevron
        divider
        onPress={onPress}
      />
    );

    expect(getByText("DPDP Data Export")).toBeTruthy();
    expect(getByText("Ready")).toBeTruthy();
    await fireEvent.press(getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(
      <ThemeProvider>
        <ListRow title="DPDP Data Export" loading error="Retry shortly" onPress={onPress} />
      </ThemeProvider>
    );
    expect(getByText("Retry shortly")).toBeTruthy();
    await fireEvent.press(getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("renders Avatar with Rhythm ring, initials fallback on error, and gated press", async () => {
    const onPress = jest.fn();
    const { getByTestId, getByText, rerender } = await renderWithTheme(
      <Avatar
        testID="avatar"
        uri="https://example.com/asha.jpg"
        name="Asha Rao"
        size={56}
        rhythmDays={5}
        showBadge
        onPress={onPress}
      />
    );

    await fireEvent(getByTestId("avatar-image"), "error");
    expect(getByText("AR")).toBeTruthy();
    await fireEvent.press(getByTestId("avatar"));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(
      <ThemeProvider>
        <Avatar testID="avatar" name="Asha Rao" loading onPress={onPress} />
      </ThemeProvider>
    );
    await fireEvent.press(getByTestId("avatar"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

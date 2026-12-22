import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor, within } from "@testing-library/react-native";
import TodayScreen from "@/app/(tabs)/index";
import { TodayDayWrapCard } from "@/src/components/today/TodayDayWrapCard";
import type { DayWrapReflectionId } from "@/src/components/today/todayHelpers";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import * as haptics from "@/src/lib/haptics";
import * as offlineQueue from "@/src/lib/offlineQueue";

const mockPush = jest.fn();
let mockIsDemoUser = false;

jest.mock("react-native-reanimated", () => {
  const base = jest.requireActual<Record<string, unknown>>("../jest.reanimated.mock");
  return {
    ...base,
    useEvent: (cb: (event: unknown) => void) => cb,
    useHandler: () => ({ doDependenciesDiffer: false, context: {} }),
    useComposedEventHandler:
      (handlers: readonly (((event: unknown) => void) | null)[]) => (event: unknown) => {
        for (const h of handlers) h?.(event);
      },
    isSharedValue: (val: unknown) =>
      Boolean(val && typeof val === "object" && "_isReanimatedSharedValue" in val),
  };
});

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => {
      cb();
    }, [cb]);
  },
}));

jest.mock("@/src/context/AuthContext", () => ({
  useAuth: () => ({
    displayName: "Aarav Patel",
    userId: "u-1",
    token: "tok",
    me: { id: "u-1", display_name: "Aarav Patel", is_demo: mockIsDemoUser },
  }),
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function renderWithProviders(node: React.ReactElement) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <BottomSheetModalProvider>
            <ToastProvider>{node}</ToastProvider>
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function stubTodayApi(overrides?: {
  readonly schedule?: { id: string; scheduled_time: string; activity_type: string; title: string; status: string }[];
  readonly loggedMl?: number;
  readonly challengeList?: { id: string; title: string; category: string; challenge_type: string; participants: { user_id: string; score: number }[] }[];
  readonly feedItems?: { id: string; user_id: string; author_name: string; post_type: string; caption: string; visibility: string; reactions_count: number; comments_count: number; created_at: string }[];
}) {
  const defaultSchedule = overrides?.schedule ?? [
    { id: "m1", scheduled_time: "07:15", activity_type: "hydration", title: "Morning Water", status: "overdue" },
    { id: "m2", scheduled_time: "08:30", activity_type: "meal", title: "Breakfast", status: "upcoming" },
    { id: "m3", scheduled_time: "11:00", activity_type: "movement", title: "Walk Break", status: "upcoming" },
    { id: "m4", scheduled_time: "13:00", activity_type: "meal", title: "Lunch", status: "upcoming" },
    { id: "m5", scheduled_time: "18:00", activity_type: "workout", title: "Strength", status: "upcoming" },
    { id: "m6", scheduled_time: "22:00", activity_type: "sleep_prep", title: "Wind Down", status: "upcoming" },
    { id: "m7", scheduled_time: "07:00", activity_type: "wake_up", title: "Wake Check-in", status: "done" },
  ];
  jest.spyOn(vitalClient, "getDailySchedule").mockResolvedValue({ items: defaultSchedule });
  jest.spyOn(vitalClient, "getNutritionSummary").mockResolvedValue({
    date: "2026-12-22",
    meal_count: 1,
    consumed: { calories: 600, protein_g: 30, carbs_g: 70, fat_g: 18, fibre_g: 8 },
    targets: { calories: 2000, protein_g: 120, carbs_g: 220, fat_g: 65, fibre_g: 30 },
    remaining: { calories: 1400, protein_g: 90, carbs_g: 150, fat_g: 47 },
    meals: [],
  });
  jest.spyOn(vitalClient, "getHydrationToday").mockResolvedValue({
    date: "2026-12-22",
    target_ml: 2500,
    logged_ml: overrides?.loggedMl ?? 500,
    remaining_ml: 2500 - (overrides?.loggedMl ?? 500),
    basis: "Weight and climate",
    measurement_disclaimer: "Container presence only.",
    timeline: [],
  });
  jest.spyOn(vitalClient, "getGamificationProfile").mockResolvedValue({
    total_xp: 620,
    level: 5,
    title: "Builder",
    streaks: [{ category: "consistency", current_count: 6, recovery_grace_days_remaining: 2 }],
    achievements_unlocked: 2,
  });
  jest.spyOn(vitalClient, "getTodayWorkout").mockResolvedValue({
    session: {
      id: "w-1",
      title: "Upper Body",
      training_style: "gym",
      status: "scheduled",
      planned_exercises: [{ name: "Row", sets: 3, reps: "10" }],
    },
  });
  jest.spyOn(vitalClient, "getChallenges").mockResolvedValue(overrides?.challengeList ?? []);
  jest.spyOn(vitalClient, "getFeed").mockResolvedValue({ items: overrides?.feedItems ?? [], tab: "for_you" });
  jest.spyOn(vitalClient, "getNotifications").mockResolvedValue([
    { id: "n1", category: "xp", title: "Hydration logged", body: "+15 XP", is_read: false, delivered_at: "2026-12-22T08:00:00Z" },
    { id: "n2", category: "xp", title: "Read alert", body: "Earlier", is_read: true, delivered_at: "2026-12-22T07:00:00Z" },
  ]);
  jest.spyOn(offlineQueue, "listQueuedEvidence").mockResolvedValue([]);
}

function DayWrapHarness({ hour }: { readonly hour: number }) {
  const [reflection, setReflection] = React.useState<DayWrapReflectionId | null>(null);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  return (
    <TodayDayWrapCard
      momentumPercent={85}
      todayXp={45}
      totalXp={620}
      completedCount={5}
      scheduleCount={6}
      isRestDay={false}
      workoutTitle="Upper Body"
      selectedReflection={reflection}
      onSelectReflection={setReflection}
      previewOpen={previewOpen}
      onTogglePreview={() => setPreviewOpen((p) => !p)}
      currentHour={hour}
    />
  );
}

describe("Stage 3 Today Screen Redesign", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsDemoUser = false;
    jest.spyOn(Date.prototype, "getHours").mockReturnValue(10);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("opens Momentum breakdown BottomSheet with 4 domains and recovery note, and hides PENDING copy", async () => {
    stubTodayApi();
    const view = await renderWithProviders(<TodayScreen />);

    await waitFor(() => expect(view.getByTestId("today-hero-card")).toBeTruthy());
    expect(view.getByText(/Level 5 · Builder/)).toBeTruthy();
    expect(view.getByText(/620 VITAL XP/)).toBeTruthy();
    expect(view.getByText(/Rhythm: 6d · 2 grace/)).toBeTruthy();
    expect(view.getByLabelText("Notifications, 1 unread")).toBeTruthy();
    expect(view.queryByText(/pending/i)).toBeNull();
    expect(view.getAllByText("Still open").length).toBeGreaterThanOrEqual(1);
    expect(view.getByTestId("today-community-empty")).toBeTruthy();
    expect(view.queryByTestId("momentum-celebrate-lottie")).toBeNull();

    await fireEvent.press(view.getByTestId("today-hero-card"));
    expect(view.getByText("Today's Momentum Breakdown")).toBeTruthy();
    expect(view.getByText("Planned recovery days count at 100% Momentum.")).toBeTruthy();
    expect(view.getByText("Fuel")).toBeTruthy();
    expect(view.getByText("Rest")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Close"));
  });

  it("fires 100% Momentum Lottie burst and success haptic once when all missions complete", async () => {
    const hapticSpy = jest.spyOn(haptics, "triggerHaptic");
    stubTodayApi({
      schedule: [
        { id: "m1", scheduled_time: "08:00", activity_type: "meal", title: "Breakfast", status: "done" },
      ],
    });
    const view = await renderWithProviders(<TodayScreen />);

    await waitFor(() => expect(view.getByTestId("momentum-celebrate-lottie")).toBeTruthy());
    expect(hapticSpy).toHaveBeenCalledWith("success");
    expect(hapticSpy.mock.calls.filter(([k]) => k === "success")).toHaveLength(1);
  });

  it("logs +150/+250/+500 ml water with Toast confirmation and runs Next Up Adapt + VITA dismiss", async () => {
    stubTodayApi();
    const waterSpy = jest.spyOn(vitalClient, "logHydration").mockResolvedValue({});
    const adaptSpy = jest.spyOn(vitalClient, "rescheduleItem").mockResolvedValue({});
    const view = await renderWithProviders(<TodayScreen />);

    await waitFor(() => expect(view.getByTestId("quick-water-chip-150")).toBeTruthy());
    await fireEvent.press(view.getByTestId("quick-water-chip-150"));
    await waitFor(() => expect(view.getByText("Logged 150 ml water")).toBeTruthy());
    await fireEvent.press(view.getByTestId("quick-water-chip-250"));
    await waitFor(() => expect(view.getByText("Logged 250 ml water")).toBeTruthy());
    await fireEvent.press(view.getByTestId("quick-water-chip-500"));
    await waitFor(() => expect(view.getByText("Logged 500 ml water")).toBeTruthy());
    expect(waterSpy).toHaveBeenNthCalledWith(1, 150);
    expect(waterSpy).toHaveBeenNthCalledWith(2, 250);
    expect(waterSpy).toHaveBeenNthCalledWith(3, 500);

    expect(view.getAllByTestId("today-vita-strip")).toHaveLength(1);
    await fireEvent.press(view.getByLabelText("Dismiss VITA suggestion"));
    expect(view.queryByTestId("today-vita-strip")).toBeNull();

    await fireEvent.press(within(view.getByTestId("today-next-up-card")).getByLabelText("Adapt"));
    await fireEvent.press(view.getByText("Take a Planned Recovery Day"));
    expect(adaptSpy).toHaveBeenCalledWith("m1", "recovery_day");
  });

  it("handles Day Wrap preview toggle before 18:00, auto-visibility at evening, and reflection chips", async () => {
    const dayView = await renderWithProviders(<DayWrapHarness hour={10} />);
    expect(dayView.queryByTestId("today-day-wrap-card")).toBeNull();
    await fireEvent.press(dayView.getByLabelText("Evening Day Wrap"));
    expect(dayView.getByTestId("today-day-wrap-card")).toBeTruthy();

    const eveningView = await renderWithProviders(<DayWrapHarness hour={19} />);
    expect(eveningView.getByTestId("today-day-wrap-card")).toBeTruthy();
    await fireEvent.press(eveningView.getByTestId("day-wrap-chip-tired"));
    expect(eveningView.getByTestId("day-wrap-acknowledgment")).toBeTruthy();
  });

  it("renders DemoBadge only when is_demo is true and shows error Banner retry on failure", async () => {
    mockIsDemoUser = true;
    jest.spyOn(vitalClient, "getDailySchedule").mockRejectedValue(new Error("Offline timeout"));
    jest.spyOn(offlineQueue, "listQueuedEvidence").mockResolvedValue([]);

    const view = await renderWithProviders(<TodayScreen />);
    await waitFor(() => expect(view.getByText("Offline timeout")).toBeTruthy());
    expect(view.getByText("Demo estimate")).toBeTruthy();
    expect(view.getByText("Retry")).toBeTruthy();
  });
});

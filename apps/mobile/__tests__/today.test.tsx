import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { TodayCommunityCard } from "@/src/components/today/TodayCommunityCard";
import { TodayMissionsCard } from "@/src/components/today/TodayMissionsCard";
import { TodayVitaStrip } from "@/src/components/today/TodayVitaStrip";
import { ThemeProvider } from "@/src/context/ThemeContext";
import type { FeedPost, ScheduleItem } from "@/src/lib/api";
import { i18n, initI18n } from "@/src/lib/i18n";
import { resolveActivityXpCode, resolveMissionVerifyActivityType } from "@/src/lib/schedule";

function makeMission(overrides: Partial<ScheduleItem> & { readonly id: string }): ScheduleItem {
  return {
    scheduled_time: "08:00",
    activity_type: "movement",
    title: "Morning Walk",
    status: "upcoming",
    ...overrides,
  };
}

describe("Today modular components, schedule helpers, and i18n init", () => {
  it("initializes i18next singleton cleanly via named init binding", () => {
    const instance = initI18n();
    expect(instance).toBe(i18n);
    expect(instance.isInitialized).toBe(true);
  });

  it("maps activity types to XP codes and camera verification types", () => {
    expect(resolveActivityXpCode("gym")).toBe("complete_workout");
    expect(resolveActivityXpCode("drinking_water")).toBe("hydration_target");
    expect(resolveActivityXpCode("eating_lunch")).toBe("meal_logging");
    expect(resolveActivityXpCode("running")).toBe("movement_goal");
    expect(resolveActivityXpCode("unknown_activity")).toBeUndefined();

    expect(
      resolveMissionVerifyActivityType(makeMission({ id: "m1", activity_type: "meal" }))
    ).toBe("eating_lunch");
    expect(
      resolveMissionVerifyActivityType(makeMission({ id: "m2", activity_type: "hydration" }))
    ).toBe("drinking_water");
    expect(
      resolveMissionVerifyActivityType(
        makeMission({
          id: "m3",
          activity_type: "workout",
          details: { training_style: "calisthenics" },
        })
      )
    ).toBe("calisthenics");
    expect(
      resolveMissionVerifyActivityType(makeMission({ id: "m4", activity_type: "workout" }))
    ).toBe("gym");
    expect(
      resolveMissionVerifyActivityType(makeMission({ id: "m5", activity_type: "movement" }))
    ).toBe("running");
  });

  it("renders grouped missions, toggles Show all and Done sections, and fires callbacks", async () => {
    const items: ScheduleItem[] = [
      makeMission({ id: "1", title: "Due Run", status: "due", activity_type: "movement" }),
      makeMission({ id: "2", title: "Next Meal", status: "upcoming", activity_type: "meal" }),
      makeMission({ id: "3", title: "Next Sip", status: "upcoming", activity_type: "hydration" }),
      makeMission({ id: "4", title: "Later Lift", status: "upcoming", activity_type: "workout" }),
      makeMission({ id: "5", title: "Later Stretch", status: "upcoming", activity_type: "recovery" }),
      makeMission({ id: "6", title: "Hidden Later", status: "upcoming", activity_type: "movement" }),
      makeMission({ id: "7", title: "Done Morning", status: "done", activity_type: "wake_up" }),
    ];

    const onToggleShowAll = jest.fn();
    const onToggleShowDone = jest.fn();
    const onAdapt = jest.fn();
    const onMarkDone = jest.fn();
    const onVerify = jest.fn();

    const { getByLabelText, getByText, queryByText, rerender } = await render(
      <ThemeProvider>
        <TodayMissionsCard
          schedule={items}
          showAllMissions={false}
          onToggleShowAll={onToggleShowAll}
          showDoneMissions={false}
          onToggleShowDone={onToggleShowDone}
          completingItemId={null}
          onAdapt={onAdapt}
          onMarkDone={onMarkDone}
          onVerify={onVerify}
          onOpenTrain={jest.fn()}
        />
      </ThemeProvider>
    );

    expect(getByText("NOW")).toBeTruthy();
    expect(getByText("NEXT")).toBeTruthy();
    expect(getByText("LATER")).toBeTruthy();
    expect(getByText("Due Run")).toBeTruthy();
    expect(queryByText("Hidden Later")).toBeNull();
    expect(queryByText("Done Morning")).toBeNull();

    await fireEvent.press(getByText("Show all (6 active)"));
    expect(onToggleShowAll).toHaveBeenCalledTimes(1);

    await fireEvent.press(getByText("Done (1)"));
    expect(onToggleShowDone).toHaveBeenCalledTimes(1);

    await rerender(
      <ThemeProvider>
        <TodayMissionsCard
          schedule={items}
          showAllMissions
          onToggleShowAll={onToggleShowAll}
          showDoneMissions
          onToggleShowDone={onToggleShowDone}
          completingItemId={null}
          onAdapt={onAdapt}
          onMarkDone={onMarkDone}
          onVerify={onVerify}
          onOpenTrain={jest.fn()}
        />
      </ThemeProvider>
    );

    expect(getByText("Hidden Later")).toBeTruthy();
    expect(getByText("Done Morning")).toBeTruthy();
    expect(getByText("Show fewer active missions")).toBeTruthy();

    await fireEvent.press(getByLabelText("Adapt Due Run"));
    expect(onAdapt).toHaveBeenCalledWith(items[0]);
    await fireEvent.press(getByLabelText("Verify Due Run"));
    expect(onVerify).toHaveBeenCalledWith(items[0]);
    await fireEvent.press(getByLabelText("Mark Later Stretch done"));
    expect(onMarkDone).toHaveBeenCalledWith(items[4]);
  });

  it("renders TodayCommunityCard challenges, chasers, cheer action, and 18+ disclaimer", async () => {
    const onCheerPost = jest.fn();
    const onOpenBattles = jest.fn();
    const onOpenPulse = jest.fn();
    const posts: FeedPost[] = [
      {
        id: "post-1",
        user_id: "u-1",
        author_name: "Asha",
        post_type: "flex",
        caption: "5k steady run",
        visibility: "friends",
        reactions_count: 3,
        comments_count: 1,
        created_at: "2026-12-20T08:00:00Z",
      },
    ];

    const { getByText, getByLabelText } = await render(
      <ThemeProvider>
        <TodayCommunityCard
          challenges={[
            { id: "c-1", title: "7-Day Hydration", category: "consistency", participants: [1, 2] },
          ]}
          feedMoves={posts}
          onOpenBattles={onOpenBattles}
          onOpenPulse={onOpenPulse}
          onCheerPost={onCheerPost}
        />
      </ThemeProvider>
    );

    expect(getByText("7-Day Hydration")).toBeTruthy();
    expect(getByText(/Non-diagnostic wellness guidance for adults \(18\+\)/)).toBeTruthy();
    await fireEvent.press(getByLabelText("Cheer Asha"));
    expect(onCheerPost).toHaveBeenCalledWith("post-1");
  });

  it("renders TodayVitaStrip workout tip when workoutCompleted is false and hides it when true", async () => {
    const { getByText, queryByText, rerender } = await render(
      <ThemeProvider>
        <TodayVitaStrip
          nutrition={null}
          hydration={null}
          workoutTitle="Upper Body"
          workoutCompleted={false}
          isRestDay={false}
          remainingMissionsCount={1}
          dismissed={false}
          onDismiss={jest.fn()}
          onAskVita={jest.fn()}
        />
      </ThemeProvider>
    );
    expect(getByText("Upper Body is scheduled today")).toBeTruthy();

    await rerender(
      <ThemeProvider>
        <TodayVitaStrip
          nutrition={null}
          hydration={null}
          workoutTitle="Upper Body"
          workoutCompleted
          isRestDay={false}
          remainingMissionsCount={1}
          dismissed={false}
          onDismiss={jest.fn()}
          onAskVita={jest.fn()}
        />
      </ThemeProvider>
    );
    expect(queryByText("Upper Body is scheduled today")).toBeNull();
    expect(getByText("1 activity item(s) still open")).toBeTruthy();
  });
});

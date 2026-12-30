import React, { useCallback } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { YouMarketplaceCard } from "@/src/components/marketplace/YouMarketplaceCard";
import { useYouProfileState } from "@/src/components/you/useYouProfileState";
import { YouProfileHeader } from "@/src/components/you/YouProfileHeader";
import { YouSheets } from "@/src/components/you/YouSheets";
import { type YouTabId, YouTabContent } from "@/src/components/you/YouTabContent";
import { useAuth } from "@/src/context/AuthContext";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import { useTabContentPadding } from "@/src/lib/layout";
import { SPACING, TYPE } from "@/src/theme/tokens";

const YOU_TABS: readonly { readonly id: YouTabId; readonly labelKey: string }[] = [
  { id: "showcase", labelKey: "you.showcaseTab" },
  { id: "posts", labelKey: "you.postsTab" },
  { id: "achievements", labelKey: "you.achievementsTab" },
  { id: "workouts", labelKey: "you.workoutsTab" },
  { id: "progress", labelKey: "you.progressTab" },
];

export default function YouProfileScreen() {
  const router = useRouter();
  const { userId, me, refreshMe } = useAuth();
  const { palette } = useTheme();
  const { t } = useLocale();
  const tabContentPadding = useTabContentPadding();
  const state = useYouProfileState(userId, refreshMe);
  const { loadYou } = state;

  useFocusEffect(
    useCallback(() => {
      void loadYou();
    }, [loadYou])
  );

  const username = state.profile?.username ?? me?.username ?? "vital";
  const displayName = state.profile?.display_name ?? me?.display_name ?? "VITAL Athlete";

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: tabContentPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={state.refreshing}
            onRefresh={() => void state.loadYou()}
            tintColor={palette.accentLimeText}
          />
        }
      >
        {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={state.loadYou} /> : null}

        <YouProfileHeader
          username={username}
          displayName={displayName}
          profile={state.profile}
          pendingRequestsCount={state.followRequests.length}
          onOpenAccountCentre={() => router.push("/account-centre")}
          onOpenFollowList={(kind) => void state.openFollowList(kind)}
          onEditProfile={() => {
            state.setSheetError(null);
            state.setShowEdit(true);
          }}
          onShareProfile={() => {
            state.setSheetError(null);
            state.setShowQrSheet(true);
          }}
          onInviteFriends={() => {
            state.setSheetError(null);
            state.setShowQrSheet(true);
          }}
          onOpenManageRequests={() => {
            state.setSheetError(null);
            state.setShowRequestsSheet(true);
          }}
        />

        <YouMarketplaceCard
          planCode={state.subPlan}
          onOpenPlans={() => router.push("/plans")}
          onOpenCoaches={() => router.push("/coaches")}
          onOpenCoachHub={() => router.push("/coach-hub")}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.tabStrip, { borderBottomColor: palette.divider }]}
          contentContainerStyle={styles.tabRow}
        >
          {YOU_TABS.map((tabItem) => {
            const active = state.tab === tabItem.id;
            return (
              <Pressable
                key={tabItem.id}
                testID={`you-tab-${tabItem.id}`}
                onPress={() => state.setTab(tabItem.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.tabBtn,
                  { borderBottomColor: active ? palette.accentLime : "transparent" },
                ]}
              >
                <Text
                  style={[
                    TYPE.secondary,
                    styles.tabLabel,
                    { color: active ? palette.textPrimary : palette.textSecondary, fontWeight: "700" },
                  ]}
                >
                  {t(tabItem.labelKey)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <YouTabContent
          tab={state.tab}
          profile={state.profile}
          showcase={state.showcase}
          onOpenPulse={() => router.push("/(tabs)/pulse")}
          onOpenTrain={() => router.push("/train")}
          onOpenFuel={() => router.push("/fuel")}
          onOpenTrophies={() => router.push("/trophies")}
          onOpenFlexStudio={() => router.push("/flex-card")}
          onOpenWidgets={() => router.push("/widgets-preview")}
        />
      </ScrollView>

      <YouSheets
        showEdit={state.showEdit}
        onCloseEdit={() => state.setShowEdit(false)}
        editUsername={state.editUsername}
        onChangeEditUsername={state.setEditUsername}
        editBio={state.editBio}
        onChangeEditBio={state.setEditBio}
        editCity={state.editCity}
        onChangeEditCity={state.setEditCity}
        savingProfile={state.savingProfile}
        onSaveProfile={() => void state.handleSaveProfile()}
        followSheet={state.followSheet}
        onCloseFollowSheet={() => state.setFollowSheet(null)}
        followList={state.followList}
        sheetError={state.sheetError}
        onSelectUser={(uid) => {
          state.setFollowSheet(null);
          state.setShowRequestsSheet(false);
          router.push({ pathname: "/social-profile", params: { userId: uid } });
        }}
        showQrSheet={state.showQrSheet}
        onCloseQrSheet={() => state.setShowQrSheet(false)}
        qrIdentity={{
          username,
          displayName,
          level: state.profile?.level ?? 1,
          rankTitle: state.profile?.rank_title ?? "Beginner",
        }}
        showRequestsSheet={state.showRequestsSheet}
        onCloseRequestsSheet={() => state.setShowRequestsSheet(false)}
        busyId={state.busyId}
        followRequests={state.followRequests}
        mutedUsers={state.mutedUsers}
        chasers={state.chasers}
        suggestedChasers={state.suggestedChasers}
        chaseStatuses={state.chaseStatuses}
        onRespondRequest={(reqId, action) => void state.handleRespondRequest(reqId, action)}
        onUnmuteUser={(uid) => void state.handleUnmuteUser(uid)}
        onRemoveChaser={(uid) => void state.handleRemoveChaser(uid)}
        onChaseSuggested={(uid) => void state.handleChaseSuggested(uid)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  tabStrip: { borderBottomWidth: StyleSheet.hairlineWidth },
  tabRow: { flexDirection: "row", gap: SPACING.md },
  tabBtn: {
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: { flexShrink: 1, textAlign: "center" },
});

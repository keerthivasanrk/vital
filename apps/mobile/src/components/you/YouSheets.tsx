import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { FollowRequestsAndMutesSheet } from "@/src/components/you/FollowRequestsAndMutesSheet";
import { ProfileQrSheet } from "@/src/components/you/ProfileQrSheet";
import { useTheme } from "@/src/context/ThemeContext";
import type { FollowRequestItem, MutedUserItem, SuggestedChaserItem } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { TYPE } from "@/src/theme/tokens";

export interface FollowListUser {
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
  readonly level: number;
}

interface YouSheetsProps {
  readonly showEdit: boolean;
  readonly onCloseEdit: () => void;
  readonly editUsername: string;
  readonly onChangeEditUsername: (val: string) => void;
  readonly editBio: string;
  readonly onChangeEditBio: (val: string) => void;
  readonly editCity: string;
  readonly onChangeEditCity: (val: string) => void;
  readonly savingProfile: boolean;
  readonly onSaveProfile: () => void;
  readonly followSheet: "chasers" | "chasing" | null;
  readonly onCloseFollowSheet: () => void;
  readonly followList: readonly FollowListUser[];
  readonly sheetError: string | null;
  readonly onSelectUser: (userId: string) => void;
  readonly showQrSheet: boolean;
  readonly onCloseQrSheet: () => void;
  readonly qrIdentity: {
    readonly username: string;
    readonly displayName: string;
    readonly level: number;
    readonly rankTitle: string;
  };
  readonly showRequestsSheet: boolean;
  readonly onCloseRequestsSheet: () => void;
  readonly busyId: string | null;
  readonly followRequests: readonly FollowRequestItem[];
  readonly mutedUsers: readonly MutedUserItem[];
  readonly chasers: readonly FollowListUser[];
  readonly suggestedChasers: readonly SuggestedChaserItem[];
  readonly chaseStatuses: Readonly<Record<string, string>>;
  readonly onRespondRequest: (requestId: string, action: "accept" | "reject") => void;
  readonly onUnmuteUser: (userId: string) => void;
  readonly onRemoveChaser: (userId: string) => void;
  readonly onChaseSuggested: (userId: string) => void;
}

export function YouSheets(props: YouSheetsProps) {
  const { palette } = useTheme();

  return (
    <>
      <VitalBottomSheet visible={props.showEdit} onClose={props.onCloseEdit} title="Edit Social Identity">
        {props.sheetError ? <ErrorBanner message={props.sheetError} /> : null}
        <VitalInput
          label="Username"
          value={props.editUsername}
          onChangeText={props.onChangeEditUsername}
          autoCapitalize="none"
        />
        <VitalInput label="Bio" value={props.editBio} onChangeText={props.onChangeEditBio} multiline />
        <VitalInput label="City / Location (Optional)" value={props.editCity} onChangeText={props.onChangeEditCity} />
        <VitalButton label="Save Profile" loading={props.savingProfile} onPress={props.onSaveProfile} />
      </VitalBottomSheet>

      <VitalBottomSheet
        visible={Boolean(props.followSheet)}
        onClose={props.onCloseFollowSheet}
        title={props.followSheet === "chasers" ? "Chasers" : "Chasing"}
      >
        {props.sheetError ? <ErrorBanner message={props.sheetError} /> : null}
        {props.followList.length === 0 ? (
          <EmptyState
            title={props.followSheet === "chasers" ? "No chasers yet" : "Not chasing anyone yet"}
            description="Discover and connect with athletes in Pulse to share progress and Cheers."
          />
        ) : (
          props.followList.map((u) => (
            <Pressable
              key={u.user_id}
              onPress={() => props.onSelectUser(u.user_id)}
              accessibilityRole="button"
              accessibilityLabel={`Open profile for ${u.display_name}`}
            >
              <VitalSurface elevated style={styles.followRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                    {u.display_name}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    @{u.username ?? "athlete"}
                  </Text>
                </View>
                <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
                  Rank {formatNumber(u.level)}
                </Text>
              </VitalSurface>
            </Pressable>
          ))
        )}
      </VitalBottomSheet>

      <ProfileQrSheet
        visible={props.showQrSheet}
        onClose={props.onCloseQrSheet}
        username={props.qrIdentity.username}
        displayName={props.qrIdentity.displayName}
        level={props.qrIdentity.level}
        rankTitle={props.qrIdentity.rankTitle}
      />

      <FollowRequestsAndMutesSheet
        visible={props.showRequestsSheet}
        onClose={props.onCloseRequestsSheet}
        sheetError={props.sheetError}
        busyId={props.busyId}
        followRequests={props.followRequests}
        mutedUsers={props.mutedUsers}
        chasers={props.chasers}
        suggestedChasers={props.suggestedChasers}
        chaseStatuses={props.chaseStatuses}
        onRespondRequest={props.onRespondRequest}
        onUnmuteUser={props.onUnmuteUser}
        onRemoveChaser={props.onRemoveChaser}
        onChaseSuggested={props.onChaseSuggested}
        onSelectUser={props.onSelectUser}
      />
    </>
  );
}

const styles = StyleSheet.create({
  followRow: {
    minHeight: 52,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
});

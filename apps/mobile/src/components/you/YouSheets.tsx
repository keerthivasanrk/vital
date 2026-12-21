import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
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
}

export function YouSheets({
  showEdit,
  onCloseEdit,
  editUsername,
  onChangeEditUsername,
  editBio,
  onChangeEditBio,
  editCity,
  onChangeEditCity,
  savingProfile,
  onSaveProfile,
  followSheet,
  onCloseFollowSheet,
  followList,
  sheetError,
  onSelectUser,
}: YouSheetsProps) {
  const { palette } = useTheme();

  return (
    <>
      <VitalBottomSheet visible={showEdit} onClose={onCloseEdit} title="Edit Social Identity">
        {sheetError ? <ErrorBanner message={sheetError} /> : null}
        <VitalInput
          label="Username"
          value={editUsername}
          onChangeText={onChangeEditUsername}
          autoCapitalize="none"
        />
        <VitalInput label="Bio" value={editBio} onChangeText={onChangeEditBio} multiline />
        <VitalInput label="City / Location (Optional)" value={editCity} onChangeText={onChangeEditCity} />
        <VitalButton label="Save Profile" loading={savingProfile} onPress={onSaveProfile} />
      </VitalBottomSheet>

      <VitalBottomSheet
        visible={Boolean(followSheet)}
        onClose={onCloseFollowSheet}
        title={followSheet === "chasers" ? "Chasers" : "Chasing"}
      >
        {sheetError ? <ErrorBanner message={sheetError} /> : null}
        {followList.length === 0 ? (
          <EmptyState
            title={followSheet === "chasers" ? "No chasers yet" : "Not chasing anyone yet"}
            description="Discover and connect with athletes in Pulse to share progress and Cheers."
          />
        ) : (
          followList.map((u) => (
            <Pressable
              key={u.user_id}
              onPress={() => onSelectUser(u.user_id)}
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

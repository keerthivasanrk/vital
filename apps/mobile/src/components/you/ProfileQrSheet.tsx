import React, { useMemo, useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { Copy, Link2, QrCode, Share2 } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useOptionalToast } from "@/src/components/ui/Toast";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { type SocialInvite, vitalClient } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { generateQrMatrix, QR_DEFAULT_SIZE } from "@/src/lib/qrMatrix";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface ProfileQrSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly username: string;
  readonly displayName: string;
  readonly level: number;
  readonly rankTitle: string;
}

export function ProfileQrSheet({
  visible,
  onClose,
  username,
  displayName,
  level,
  rankTitle,
}: ProfileQrSheetProps) {
  const { palette } = useTheme();
  const toast = useOptionalToast();
  const [invite, setInvite] = useState<SocialInvite | null>(null);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const handle = username.trim() || "athlete";
  const profileDeepLink = `vital://social/u/${handle}`;
  const qrPayload = invite?.deep_link ?? profileDeepLink;
  const matrix = useMemo(() => generateQrMatrix(qrPayload, QR_DEFAULT_SIZE), [qrPayload]);

  async function handleCreateInvite(): Promise<void> {
    if (creating) return;
    setCreating(true);
    setErrorMsg(null);
    setCopiedMsg(null);
    try {
      const created = await vitalClient.createSocialInvite({
        invite_type: "chaser",
        max_uses: 5,
        expires_in_days: 7,
      });
      setInvite(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create invite link.");
    } finally {
      setCreating(false);
    }
  }

  async function handleShare(): Promise<void> {
    const targetUrl = invite?.deep_link ?? profileDeepLink;
    const codePart = invite ? ` Use invite code ${invite.code}.` : "";
    await Share.share({
      message: `Connect with ${displayName} (@${handle}) on VITAL — Rank ${formatNumber(level)} (${rankTitle}). ${targetUrl}${codePart}`,
    });
  }

  async function handleShareInviteCode(): Promise<void> {
    if (!invite) return;
    setCopiedMsg(`Invite code ${invite.code} ready to share.`);
    toast?.showToast({ tone: "success", message: `Invite code ${invite.code} ready to share.` });
    await Share.share({
      message: `Join me on VITAL with invite code ${invite.code}: ${invite.deep_link}`,
    });
  }

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title="Profile QR & Invite"
      subtitle={`@${handle} · Rank ${formatNumber(level)} (${rankTitle})`}
    >
      {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

      <VitalSurface elevated style={styles.qrCard}>
        <View style={styles.qrBadgeRow}>
          <Badge
            tone="lime"
            label="Expo-Go Deterministic QR"
            icon={<QrCode size={12} color={palette.accentLimeText} />}
          />
        </View>
        <View style={styles.qrFrame}>
          <Svg
            testID="profile-qr-svg"
            width={168}
            height={168}
            viewBox={`0 0 ${QR_DEFAULT_SIZE} ${QR_DEFAULT_SIZE}`}
            accessibilityLabel={`QR code for ${qrPayload}`}
          >
            <Rect x={0} y={0} width={QR_DEFAULT_SIZE} height={QR_DEFAULT_SIZE} fill="#FFFFFF" />
            {matrix.map((row, rIdx) =>
              row.map((filled, cIdx) =>
                filled ? (
                  <Rect key={`${rIdx}-${cIdx}`} x={cIdx} y={rIdx} width={1} height={1} fill="#0A1017" />
                ) : null
              )
            )}
          </Svg>
        </View>
        <Text
          selectable
          testID="profile-deep-link"
          style={[TYPE.caption, { color: palette.accentCyan, textAlign: "center" }]}
        >
          {profileDeepLink}
        </Text>
      </VitalSurface>

      {invite ? (
        <VitalSurface testID="invite-code-box" style={styles.inviteBox}>
          <View style={styles.inviteHeader}>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>INVITE CODE</Text>
            <Badge
              tone="cyan"
              label={`${formatNumber(invite.uses_count)}/${formatNumber(invite.max_uses)} uses`}
            />
          </View>
          <Text selectable style={[TYPE.h2, styles.codeText, { color: palette.accentLimeText }]}>
            {invite.code}
          </Text>
          <Text selectable style={[TYPE.caption, { color: palette.textSecondary }]}>
            {invite.deep_link}
          </Text>
          {copiedMsg ? (
            <Text style={[TYPE.caption, { color: palette.successText }]}>{copiedMsg}</Text>
          ) : null}
          <VitalButton
            testID="copy-invite-code-btn"
            label="Share Invite Code"
            variant="secondary"
            compact
            icon={<Copy size={15} color={palette.textPrimary} />}
            onPress={() => void handleShareInviteCode()}
          />
        </VitalSurface>
      ) : null}

      <View style={styles.actions}>
        <VitalButton
          testID="create-invite-link-btn"
          label={invite ? "Refresh Invite Link" : "Create Invite Link"}
          variant="ai"
          loading={creating}
          icon={<Link2 size={16} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
          onPress={() => void handleCreateInvite()}
        />
        <VitalButton
          testID="share-profile-btn"
          label="Share Profile"
          variant="secondary"
          icon={<Share2 size={16} color={palette.textPrimary} />}
          onPress={() => void handleShare()}
        />
      </View>
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  qrCard: { alignItems: "center", gap: SPACING.md },
  qrBadgeRow: { alignSelf: "center" },
  qrFrame: {
    backgroundColor: "#FFFFFF",
    padding: 12,
    borderRadius: RADII.md,
  },
  inviteBox: { gap: SPACING.xs + 2 },
  inviteHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  codeText: { letterSpacing: 1.5, fontVariant: ["tabular-nums"] },
  actions: { gap: SPACING.sm },
});

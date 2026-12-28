import { useCallback, useState } from "react";
import { Share } from "react-native";
import { ImageFormat, useCanvasRef } from "@shopify/react-native-skia";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useOptionalToast } from "@/src/components/ui/Toast";
import {
  type FlexCardItem,
  type FlexCardKind,
  type FlexCardStyleKey,
  vitalClient,
} from "@/src/lib/api";

export function buildFlexCopyDefaults(
  kind: FlexCardKind,
  rhythmDays: number,
  level: number,
  rankTitle: string,
  division: string
): { readonly title: string; readonly metricSummary: string } {
  switch (kind) {
    case "rhythm_milestone":
    case "rhythm":
      return { title: "Steady Rhythm", metricSummary: `${rhythmDays}-day healthy Rhythm` };
    case "pr":
      return { title: "Personal Milestone", metricSummary: "New personal best unlocked" };
    case "level":
      return { title: `${rankTitle} Rank`, metricSummary: `Level ${level} · ${rankTitle}` };
    case "league":
      return { title: `${division} League`, metricSummary: `Active in ${division} Division` };
    case "battle":
      return { title: "7-Day Fair Battle", metricSummary: "Category-fair accountability challenge" };
  }
}

export function useFlexCardStudio(displayName: string) {
  const toast = useOptionalToast();
  const canvasRef = useCanvasRef();

  const [cardKind, setCardKind] = useState<FlexCardKind>("rhythm_milestone");
  const [styleKey, setStyleKey] = useState<FlexCardStyleKey>("aura_dark");
  const [hideBodyWeight, setHideBodyWeight] = useState(true);
  const [rhythmDays, setRhythmDays] = useState(1);
  const [level, setLevel] = useState(1);
  const [rankTitle, setRankTitle] = useState("Beginner");
  const [division, setDivision] = useState("Open");
  const [savedCards, setSavedCards] = useState<readonly FlexCardItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadContext = useCallback(async () => {
    const [gamifRes, rhythmRes, leagueRes, cardsRes] = await Promise.allSettled([
      vitalClient.getGamificationProfile(),
      vitalClient.getRhythm(),
      vitalClient.getLeagues(),
      vitalClient.getFlexCards(10),
    ]);
    if (gamifRes.status === "fulfilled") {
      setLevel(gamifRes.value.level);
      setRankTitle(gamifRes.value.title);
    }
    if (rhythmRes.status === "fulfilled") {
      setRhythmDays(Math.max(1, rhythmRes.value.rhythm_days));
    }
    if (leagueRes.status === "fulfilled") {
      setDivision(leagueRes.value.division);
    }
    if (cardsRes.status === "fulfilled") {
      setSavedCards(cardsRes.value.items);
    }
  }, []);

  const defaults = buildFlexCopyDefaults(cardKind, rhythmDays, level, rankTitle, division);
  const badge = savedCards[0]?.verification_tier ?? "T0_self_report";

  async function handleSave(): Promise<void> {
    if (saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await vitalClient.createFlexCard({
        card_kind: cardKind,
        template_key: styleKey,
        title: defaults.title,
        metric_summary: defaults.metricSummary,
        hide_body_weight: hideBodyWeight,
      });
      setSavedCards((prev) => [created, ...prev]);
      toast?.showToast({ tone: "success", message: "Flex card saved" });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save Flex card.");
    } finally {
      setSaving(false);
    }
  }

  async function handleShare(): Promise<void> {
    if (sharing) return;
    setSharing(true);
    setErrorMsg(null);
    const shareSummary = `${defaults.title} — ${defaults.metricSummary} (${displayName || "VITAL Athlete"})${hideBodyWeight ? " · Body weight kept private" : ""}`;

    try {
      const snapshot = canvasRef.current?.makeImageSnapshot?.();
      if (snapshot) {
        const base64 = snapshot.encodeToBase64(ImageFormat.PNG, 100);
        if (base64) {
          const outFile = new File(Paths.cache, `vital-flex-${Date.now()}.png`);
          outFile.create({ overwrite: true });
          await outFile.write(base64, { encoding: "base64" });
          if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(outFile.uri, {
              mimeType: "image/png",
              dialogTitle: "Share VITAL Flex Card",
            });
            return;
          }
        }
      }
      await Share.share({ message: shareSummary });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not share Flex card.");
    } finally {
      setSharing(false);
    }
  }

  return {
    canvasRef,
    cardKind,
    setCardKind,
    styleKey,
    setStyleKey,
    hideBodyWeight,
    setHideBodyWeight,
    defaults,
    badge,
    savedCards,
    saving,
    sharing,
    errorMsg,
    loadContext,
    handleSave,
    handleShare,
  };
}

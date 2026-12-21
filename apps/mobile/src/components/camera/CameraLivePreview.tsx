import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CameraView } from "expo-camera";
import { RefreshCw, Zap, ZapOff } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, TYPE } from "@/src/theme/tokens";

interface CameraLivePreviewProps {
  readonly facing: "back" | "front";
  readonly torchOn: boolean;
  readonly onBindCamera: (view: CameraView | null) => void;
  readonly onToggleTorch: () => void;
  readonly onToggleFacing: () => void;
}

export function CameraLivePreview({
  facing,
  torchOn,
  onBindCamera,
  onToggleTorch,
  onToggleFacing,
}: CameraLivePreviewProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.cameraWrap}>
      <CameraView
        ref={onBindCamera}
        style={styles.camera}
        facing={facing}
        enableTorch={torchOn}
      />
      <View style={styles.cameraControls}>
        <Pressable
          onPress={onToggleTorch}
          accessibilityRole="button"
          accessibilityLabel={torchOn ? "Turn torch off" : "Turn torch on"}
          style={[
            styles.camCtrlBtn,
            { backgroundColor: torchOn ? palette.accentLime : "rgba(10,16,23,0.78)" },
          ]}
        >
          {torchOn ? (
            <Zap size={18} color={palette.accentLimeInk} />
          ) : (
            <ZapOff size={18} color="#F5F7FA" />
          )}
        </Pressable>
        <Pressable
          onPress={onToggleFacing}
          accessibilityRole="button"
          accessibilityLabel="Flip camera"
          style={[styles.camCtrlBtn, { backgroundColor: "rgba(10,16,23,0.78)" }]}
        >
          <RefreshCw size={18} color="#F5F7FA" />
        </Pressable>
      </View>
      <View style={styles.lowLightPill}>
        <Text style={[TYPE.caption, { color: "#F5F7FA" }]}>
          Low light? Toggle Torch for sharper detection.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cameraWrap: { flex: 1 },
  camera: { flex: 1 },
  cameraControls: { position: "absolute", top: 16, right: 16, flexDirection: "row", gap: 10 },
  camCtrlBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  lowLightPill: {
    position: "absolute",
    bottom: 14,
    alignSelf: "center",
    backgroundColor: "rgba(10,16,23,0.78)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
});

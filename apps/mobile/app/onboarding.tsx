import React from "react";
import { useRouter } from "expo-router";
import { OnboardingFlow } from "@/src/components/auth/OnboardingFlow";
import { useAuth } from "@/src/context/AuthContext";

export default function OnboardingRoute() {
  const router = useRouter();
  const { completeSetup } = useAuth();

  return (
    <OnboardingFlow
      onComplete={() => {
        completeSetup();
        router.replace("/(tabs)");
      }}
    />
  );
}

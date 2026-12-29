import { useCallback, useMemo, useState } from "react";
import { useOptionalToast } from "@/src/components/ui/Toast";
import {
  type DiscountTier,
  type EntitlementsSummaryResponse,
  type MembershipPlanItem,
  type SubscriptionState,
  vitalClient,
} from "@/src/lib/api";

const PLAN_ORDER: Readonly<Record<string, number>> = {
  free: 0,
  plus: 1,
  plus_annual: 2,
  pro: 3,
};

function sortPlans(rawPlans: readonly MembershipPlanItem[]): MembershipPlanItem[] {
  return [...rawPlans].sort((a, b) => {
    const codeA = a.code ?? a.name.toLowerCase();
    const codeB = b.code ?? b.name.toLowerCase();
    const rankA = PLAN_ORDER[codeA] ?? a.sort_order ?? 99;
    const rankB = PLAN_ORDER[codeB] ?? b.sort_order ?? 99;
    return rankA - rankB;
  });
}

export function usePlansState() {
  const toast = useOptionalToast();
  const [plans, setPlans] = useState<MembershipPlanItem[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionState | null>(null);
  const [entitlements, setEntitlements] = useState<EntitlementsSummaryResponse | null>(null);
  const [discountTier, setDiscountTier] = useState<DiscountTier>("none");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<MembershipPlanItem | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [cancelStep, setCancelStep] = useState<"idle" | "confirm">("idle");
  const [cancelling, setCancelling] = useState(false);

  const loadAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [plansRes, subRes, entRes] = await Promise.all([
        vitalClient.getPlans(),
        vitalClient.getSubscription(),
        vitalClient.getEntitlements(),
      ]);
      const items = plansRes.items?.length
        ? plansRes.items
        : Object.entries(plansRes.plans).map(([code, item]) => ({ ...item, code: item.code ?? code }));
      setPlans(sortPlans(items));
      setSubscription(subRes);
      setEntitlements(entRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load membership plans.");
    } finally {
      setLoading(false);
    }
  }, []);

  const studentDiscountPct = useMemo(() => {
    const bps = plans.reduce(
      (max, plan) => Math.max(max, plan.discounts?.student_discount_bps ?? 0),
      0
    );
    return bps > 0 ? Math.round(bps / 100) : 20;
  }, [plans]);

  const annualSavingsPct = useMemo(() => {
    const plusPlan = plans.find((p) => (p.code ?? "") === "plus");
    const annualPlan = plans.find((p) => (p.code ?? "") === "plus_annual");
    const monthlyPaise = plusPlan ? (plusPlan.price_paise ?? plusPlan.price_inr * 100) : 0;
    const annualPaise = annualPlan ? (annualPlan.price_paise ?? annualPlan.price_inr * 100) : 0;
    if (monthlyPaise <= 0 || annualPaise <= 0) return 0;
    return Math.max(0, Math.round((1 - annualPaise / (monthlyPaise * 12)) * 100));
  }, [plans]);

  const handleRestore = useCallback(async () => {
    if (restoring) return;
    setRestoring(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.restoreSubscription();
      const msg = res.restored
        ? "Membership and entitlements synced."
        : "Free baseline active — no paid plan found to restore.";
      setStatusMsg(msg);
      toast?.showToast({ tone: "success", message: msg });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not restore purchases.");
    } finally {
      setRestoring(false);
    }
  }, [loadAll, restoring, toast]);

  const handleConfirmCancel = useCallback(async () => {
    if (cancelling) return;
    setCancelling(true);
    setErrorMsg(null);
    try {
      await vitalClient.cancelSubscription({ confirm: true });
      setCancelStep("idle");
      const msg = "Membership will end at period end; convenience perks stay active until then.";
      setStatusMsg(msg);
      toast?.showToast({ tone: "info", message: msg });
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update cancellation.");
    } finally {
      setCancelling(false);
    }
  }, [cancelling, loadAll, toast]);

  const openCheckout = useCallback((plan: MembershipPlanItem) => {
    setSelectedPlan(plan);
    setCheckoutOpen(true);
  }, []);

  const closeCheckout = useCallback(() => {
    setCheckoutOpen(false);
  }, []);

  const handleCheckoutSuccess = useCallback(
    async (updatedSub: SubscriptionState) => {
      setSubscription(updatedSub);
      setCheckoutOpen(false);
      setStatusMsg("Membership updated and entitlements active.");
      toast?.showToast({ tone: "success", message: "Membership updated." });
      await loadAll();
    },
    [loadAll, toast]
  );

  return {
    plans,
    subscription,
    entitlements,
    discountTier,
    setDiscountTier,
    studentDiscountPct,
    annualSavingsPct,
    loading,
    errorMsg,
    statusMsg,
    selectedPlan,
    checkoutOpen,
    restoring,
    cancelStep,
    setCancelStep,
    cancelling,
    loadAll,
    handleRestore,
    handleConfirmCancel,
    openCheckout,
    closeCheckout,
    handleCheckoutSuccess,
  };
}

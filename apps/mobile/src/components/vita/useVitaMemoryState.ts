import { useCallback, useState } from "react";
import { useOptionalToast } from "@/src/components/ui/Toast";
import { type CoachMemoryItem, vitalClient } from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";

export function useVitaMemoryState() {
  const toast = useOptionalToast();
  const [memories, setMemories] = useState<CoachMemoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMemories = useCallback(async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await vitalClient.getCoachMemories();
      setMemories(res.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load VITA memories.");
    } finally {
      setLoading(false);
    }
  }, []);

  const addMemory = useCallback(
    async (rawKey: string, rawValue: string): Promise<boolean> => {
      const key = rawKey.trim();
      const value = rawValue.trim();
      if (key.length < 2 || value.length < 2) {
        setErrorMsg("Enter both a preference key and memory value (at least 2 characters each).");
        return false;
      }
      if (busy) return false;
      setBusy(true);
      setErrorMsg(null);
      try {
        const created = await vitalClient.addCoachMemory(key, value);
        setMemories((prev) => [created, ...prev.filter((m) => m.id !== created.id)]);
        triggerHaptic("success");
        toast?.showToast({ tone: "success", message: "Memory saved" });
        return true;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not add memory.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, toast]
  );

  const editMemory = useCallback(
    async (memoryId: string, rawValue: string): Promise<boolean> => {
      const value = rawValue.trim();
      if (value.length < 2) {
        setErrorMsg("Memory value must be at least 2 characters.");
        return false;
      }
      if (busy) return false;
      setBusy(true);
      setErrorMsg(null);
      try {
        const updated = await vitalClient.updateCoachMemory(memoryId, value);
        setMemories((prev) => prev.map((m) => (m.id === memoryId ? updated : m)));
        triggerHaptic("success");
        toast?.showToast({ tone: "success", message: "Memory updated" });
        return true;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not update memory.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, toast]
  );

  const removeMemory = useCallback(
    async (memoryId: string): Promise<void> => {
      if (busy) return;
      setBusy(true);
      setErrorMsg(null);
      try {
        await vitalClient.deleteCoachMemory(memoryId);
        setMemories((prev) => prev.filter((m) => m.id !== memoryId));
        triggerHaptic("selection");
        toast?.showToast({ tone: "info", message: "Memory removed" });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not delete memory.");
      } finally {
        setBusy(false);
      }
    },
    [busy, toast]
  );

  return {
    memories,
    loading,
    busy,
    errorMsg,
    loadMemories,
    addMemory,
    editMemory,
    removeMemory,
  };
}

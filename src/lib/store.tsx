import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { backend } from "./backend";
import type { GoalInput, PresetInput, Settings, Snapshot, TransactionInput } from "./types";

interface AppStore {
  snapshot: Snapshot | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  createTransaction: (input: TransactionInput) => Promise<void>;
  updateTransaction: (id: string, input: TransactionInput) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  createPreset: (input: PresetInput) => Promise<void>;
  updatePreset: (id: string, input: PresetInput) => Promise<void>;
  deletePreset: (id: string) => Promise<void>;
  createGoal: (input: GoalInput) => Promise<void>;
  updateGoal: (id: string, input: GoalInput) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  updateSettings: (input: Settings) => Promise<void>;
  seedDemo: () => Promise<void>;
  clearAll: () => Promise<void>;
}

const AppStoreContext = createContext<AppStore | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSnapshot(await backend.loadSnapshot());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The ledger could not be opened.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const next = await backend.loadSnapshot();
        if (active) setSnapshot(next);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "The ledger could not be opened.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AppStore>(
    () => ({
      snapshot,
      loading,
      error,
      reload,
      createTransaction: async (input) => setSnapshot(await backend.createTransaction(input)),
      updateTransaction: async (id, input) => setSnapshot(await backend.updateTransaction(id, input)),
      deleteTransaction: async (id) => setSnapshot(await backend.deleteTransaction(id)),
      createPreset: async (input) => setSnapshot(await backend.createPreset(input)),
      updatePreset: async (id, input) => setSnapshot(await backend.updatePreset(id, input)),
      deletePreset: async (id) => setSnapshot(await backend.deletePreset(id)),
      createGoal: async (input) => setSnapshot(await backend.createGoal(input)),
      updateGoal: async (id, input) => setSnapshot(await backend.updateGoal(id, input)),
      deleteGoal: async (id) => setSnapshot(await backend.deleteGoal(id)),
      updateSettings: async (input) => setSnapshot(await backend.updateSettings(input)),
      seedDemo: async () => setSnapshot(await backend.seedDemo()),
      clearAll: async () => setSnapshot(await backend.clearAll()),
    }),
    [snapshot, loading, error, reload],
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useApp(): AppStore {
  const context = useContext(AppStoreContext);
  if (!context) throw new Error("useApp must be used inside AppStoreProvider.");
  return context;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export interface UnsavedGuard {
  isDirty: boolean;
  save: () => Promise<void>;
}

interface PendingNav {
  onProceed: () => void;
}

interface Ctx {
  register: (guard: UnsavedGuard | null) => void;
  requestNavigate: (onProceed: () => void) => boolean;
  pending: PendingNav | null;
  saveAndProceed: () => Promise<boolean>;
  discardAndProceed: () => void;
  cancel: () => void;
}

const UnsavedChangesCtx = createContext<Ctx | null>(null);

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const guardRef = useRef<UnsavedGuard | null>(null);
  const [pending, setPending] = useState<PendingNav | null>(null);

  const register = useCallback((guard: UnsavedGuard | null) => {
    guardRef.current = guard;
  }, []);

  const requestNavigate = useCallback((onProceed: () => void) => {
    if (guardRef.current?.isDirty) {
      setPending({ onProceed });
      return true;
    }
    return false;
  }, []);

  const cancel = useCallback(() => setPending(null), []);

  const discardAndProceed = useCallback(() => {
    setPending((p) => {
      p?.onProceed();
      return null;
    });
  }, []);

  const saveAndProceed = useCallback(async () => {
    const current = pending;
    const guard = guardRef.current;
    if (!current || !guard) return false;
    try {
      await guard.save();
    } catch {
      return false;
    }
    setPending(null);
    current.onProceed();
    return true;
  }, [pending]);

  const value = useMemo<Ctx>(
    () => ({
      register,
      requestNavigate,
      pending,
      saveAndProceed,
      discardAndProceed,
      cancel,
    }),
    [register, requestNavigate, pending, saveAndProceed, discardAndProceed, cancel],
  );

  return <UnsavedChangesCtx.Provider value={value}>{children}</UnsavedChangesCtx.Provider>;
}

export function useUnsavedChanges(): Ctx {
  const ctx = useContext(UnsavedChangesCtx);
  if (!ctx) {
    throw new Error("useUnsavedChanges must be used inside <UnsavedChangesProvider>");
  }
  return ctx;
}

export function useRegisterUnsavedChanges(isDirty: boolean, save: () => Promise<void>) {
  const { register } = useUnsavedChanges();
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    register({ isDirty, save: () => saveRef.current() });
    return () => register(null);
  }, [isDirty, register]);
}

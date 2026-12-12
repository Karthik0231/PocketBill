import React, { createContext, useContext, useMemo, useCallback } from 'react';
import { DomainPackConfig, DomainPackId, ModuleId, TerminologyDict, UserLayoutOverrides } from '@/types/domain-pack';
import { BUILTIN_PACKS, validateAndSanitizePackJson } from '@/lib/domain-packs/registry';
import { KIRANA_PACK } from '@/lib/domain-packs/kirana-pack';
import { useSettings } from './SettingsContext';

interface DomainContextValue {
  activePack: DomainPackConfig;
  allPacks: DomainPackConfig[];
  overrides: UserLayoutOverrides;
  t: (key: keyof TerminologyDict, fallback?: string) => string;
  isModuleEnabled: (moduleId: ModuleId) => boolean;
  navModules: ModuleId[];
  setActivePackId: (packId: DomainPackId) => Promise<void>;
  updateOverrides: (patch: Partial<UserLayoutOverrides>) => Promise<void>;
  resetToDomainDefault: () => Promise<void>;
  importCustomPack: (jsonString: string) => Promise<{ success: boolean; message: string; packId?: string }>;
  exportCustomPack: (packId?: string) => string;
}

const DEFAULT_OVERRIDES: UserLayoutOverrides = {
  density: 'comfortable',
  easyMode: false,
  navOrder: ['billing', 'products', 'customers', 'invoices', 'reports', 'khata', 'settings'],
  hiddenNavItems: [],
  billingLayout: 'grid',
  terminologyOverrides: {},
  hiddenProductFields: [],
  hiddenCustomerFields: [],
};

const DomainContext = createContext<DomainContextValue | null>(null);

export const DomainProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings, updateSettings } = useSettings();

  const activePackId = settings.activeDomainPackId || 'kirana-general';
  const customPacks = settings.customDomainPacks || {};

  const allPacks = useMemo(() => {
    const list = Object.values(BUILTIN_PACKS);
    Object.values(customPacks).forEach((cp) => {
      if (!list.some((p) => p.id === cp.id)) {
        list.push(cp);
      }
    });
    return list;
  }, [customPacks]);

  const activePack = useMemo(() => {
    return (
      customPacks[activePackId] ||
      BUILTIN_PACKS[activePackId] ||
      KIRANA_PACK
    );
  }, [activePackId, customPacks]);

  const packOverrides = (settings.domainOverrides && settings.domainOverrides[activePack.id]) || {};

  const effectiveOverrides: UserLayoutOverrides = useMemo(() => {
    return {
      density: packOverrides.density || 'comfortable',
      easyMode: packOverrides.easyMode ?? false,
      navOrder: packOverrides.navOrder || activePack.enabledModules,
      hiddenNavItems: packOverrides.hiddenNavItems || [],
      billingLayout: packOverrides.billingLayout || activePack.defaultBillingLayout,
      terminologyOverrides: packOverrides.terminologyOverrides || {},
      hiddenProductFields: packOverrides.hiddenProductFields || [],
      hiddenCustomerFields: packOverrides.hiddenCustomerFields || [],
    };
  }, [packOverrides, activePack]);

  const t = useCallback(
    (key: keyof TerminologyDict, fallback?: string): string => {
      if (effectiveOverrides.terminologyOverrides[key]) {
        return effectiveOverrides.terminologyOverrides[key]!;
      }
      return activePack.terminology[key] || fallback || String(key);
    },
    [effectiveOverrides.terminologyOverrides, activePack.terminology]
  );

  const isModuleEnabled = useCallback(
    (moduleId: ModuleId): boolean => {
      if (!activePack.enabledModules.includes(moduleId)) return false;
      if (effectiveOverrides.hiddenNavItems.includes(moduleId)) return false;
      return true;
    },
    [activePack.enabledModules, effectiveOverrides.hiddenNavItems]
  );

  const navModules = useMemo(() => {
    const order = effectiveOverrides.navOrder.filter((m) =>
      activePack.enabledModules.includes(m) && !effectiveOverrides.hiddenNavItems.includes(m)
    );
    // Append any enabled modules missing from custom sort order
    activePack.enabledModules.forEach((m) => {
      if (!order.includes(m) && !effectiveOverrides.hiddenNavItems.includes(m)) {
        order.push(m);
      }
    });
    return order;
  }, [effectiveOverrides.navOrder, effectiveOverrides.hiddenNavItems, activePack.enabledModules]);

  const setActivePackId = async (packId: DomainPackId) => {
    await updateSettings({
      activeDomainPackId: packId,
      billing: {
        ...settings.billing,
        industry: packId as any,
      },
    });
  };

  const updateOverrides = async (patch: Partial<UserLayoutOverrides>) => {
    const currentDomainOverrides = settings.domainOverrides || {};
    const updatedForPack = {
      ...currentDomainOverrides[activePack.id],
      ...patch,
    };
    await updateSettings({
      domainOverrides: {
        ...currentDomainOverrides,
        [activePack.id]: updatedForPack,
      },
    });
  };

  const resetToDomainDefault = async () => {
    const currentDomainOverrides = settings.domainOverrides || {};
    const updated = { ...currentDomainOverrides };
    delete updated[activePack.id];
    await updateSettings({
      ...settings,
      domainOverrides: updated,
    });
  };

  const importCustomPack = async (jsonString: string): Promise<{ success: boolean; message: string; packId?: string }> => {
    const validation = validateAndSanitizePackJson(jsonString);
    if (!validation.valid || !validation.pack) {
      return {
        success: false,
        message: validation.error || 'Failed to validate pack schema.',
      };
    }

    const newPack = validation.pack;
    const existingCustomPacks = settings.customDomainPacks || {};
    const updatedCustomPacks = {
      ...existingCustomPacks,
      [newPack.id]: newPack,
    };

    await updateSettings({
      ...settings,
      customDomainPacks: updatedCustomPacks,
      activeDomainPackId: newPack.id,
    });

    return {
      success: true,
      message: `Pack "${newPack.name}" imported and activated successfully.`,
      packId: newPack.id,
    };
  };

  const exportCustomPack = (packId?: string): string => {
    const targetId = packId || activePack.id;
    const pack = customPacks[targetId] || BUILTIN_PACKS[targetId] || activePack;
    const exportablePack = {
      ...pack,
      terminology: {
        ...pack.terminology,
        ...(effectiveOverrides.terminologyOverrides || {}),
      },
      enabledModules: effectiveOverrides.navOrder.filter((m) => !effectiveOverrides.hiddenNavItems.includes(m)),
      defaultBillingLayout: effectiveOverrides.billingLayout,
    };
    return JSON.stringify(exportablePack, null, 2);
  };

  return (
    <DomainContext.Provider
      value={{
        activePack,
        allPacks,
        overrides: effectiveOverrides,
        t,
        isModuleEnabled,
        navModules,
        setActivePackId,
        updateOverrides,
        resetToDomainDefault,
        importCustomPack,
        exportCustomPack,
      }}
    >
      {children}
    </DomainContext.Provider>
  );
};

export const useDomain = (): DomainContextValue => {
  const ctx = useContext(DomainContext);
  if (!ctx) {
    throw new Error('useDomain must be used within a DomainProvider');
  }
  return ctx;
};


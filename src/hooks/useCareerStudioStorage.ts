import { useCallback, useEffect, useState } from 'react';
import type {
  ManualCareerRole,
  PerRoleWorkspaceRecord,
  ResumeVoiceProfile,
} from '../types/career';
import type { JobApplicationStatus } from '../types/inbox';
import { createEmptyResumeVoiceProfile } from '../utils/careerStudio';

const DEVICE_SCOPE = 'local-device';

function loadJson<T>(key: string, fallback: T, fallbackKey?: string): T {
  try {
    const raw =
      window.localStorage.getItem(key) ??
      (fallbackKey ? window.localStorage.getItem(fallbackKey) : null);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useCareerStudioStorage(accountEmail?: string | null) {
  const scope = accountEmail?.trim().toLowerCase() || DEVICE_SCOPE;
  const manualKey = `snowlux:career-manual:${scope}`;
  const recordsKey = `snowlux:career-records:${scope}`;
  const profileKey = `snowlux:career-profile:${scope}`;

  const deviceManualKey = `snowlux:career-manual:${DEVICE_SCOPE}`;
  const deviceRecordsKey = `snowlux:career-records:${DEVICE_SCOPE}`;
  const deviceProfileKey = `snowlux:career-profile:${DEVICE_SCOPE}`;

  const [manualRoles, setManualRoles] = useState<ManualCareerRole[]>(() =>
    loadJson(manualKey, [], deviceManualKey)
  );
  const [roleRecords, setRoleRecords] = useState<Record<string, PerRoleWorkspaceRecord>>(() =>
    loadJson(recordsKey, {}, deviceRecordsKey)
  );
  const [resumeProfile, setResumeProfile] = useState<ResumeVoiceProfile>(() =>
    loadJson(profileKey, createEmptyResumeVoiceProfile(), deviceProfileKey)
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(manualKey, JSON.stringify(manualRoles));
      if (scope === DEVICE_SCOPE) {
        window.localStorage.setItem(deviceManualKey, JSON.stringify(manualRoles));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [manualKey, deviceManualKey, scope, manualRoles]);

  useEffect(() => {
    try {
      window.localStorage.setItem(recordsKey, JSON.stringify(roleRecords));
      if (scope === DEVICE_SCOPE) {
        window.localStorage.setItem(deviceRecordsKey, JSON.stringify(roleRecords));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [recordsKey, deviceRecordsKey, scope, roleRecords]);

  useEffect(() => {
    try {
      window.localStorage.setItem(profileKey, JSON.stringify(resumeProfile));
      // Mirror profile to device default so switching or pre-auth setup carries smoothly
      window.localStorage.setItem(deviceProfileKey, JSON.stringify(resumeProfile));
    } catch {
      // ignore storage quota errors
    }
  }, [profileKey, deviceProfileKey, resumeProfile]);

  const addManualRole = useCallback(
    (input: Omit<ManualCareerRole, 'id' | 'createdAtMs' | 'updatedAtMs'>): string => {
      const now = Date.now();
      const id = `manual:${now}-${Math.random().toString(36).slice(2, 7)}`;
      const created: ManualCareerRole = {
        ...input,
        id,
        createdAtMs: now,
        updatedAtMs: now,
      };
      setManualRoles((prev) => [created, ...prev]);
      return id;
    },
    []
  );

  const deleteManualRole = useCallback((id: string) => {
    setManualRoles((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const updateManualRoleStatus = useCallback((id: string, status: JobApplicationStatus) => {
    setManualRoles((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status, updatedAtMs: Date.now() } : r))
    );
  }, []);

  const updateRoleRecord = useCallback(
    (
      roleId: string,
      updater: (prev: PerRoleWorkspaceRecord) => PerRoleWorkspaceRecord
    ) => {
      setRoleRecords((prev) => {
        const current: PerRoleWorkspaceRecord = prev[roleId] ?? {
          notes: '',
          assessment: null,
          mockQuestions: [],
          updatedAtMs: Date.now(),
        };
        return {
          ...prev,
          [roleId]: updater(current),
        };
      });
    },
    []
  );

  return {
    manualRoles,
    roleRecords,
    resumeProfile,
    setResumeProfile,
    addManualRole,
    deleteManualRole,
    updateManualRoleStatus,
    updateRoleRecord,
  };
}

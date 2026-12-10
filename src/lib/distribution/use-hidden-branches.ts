'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/AuthContext';
import { shouldHideHiddenBranch } from './transfer-queue-filter';

const STORAGE_KEY = 'ca_show_hidden_branches';

/**
 * Visibilitas branch internal (GA) untuk tampilan distribusi/SJ/SLA.
 *
 * Non-superuser selalu menyembunyikan branch tersebut. Superuser dapat
 * menampilkannya lewat toggle; preferensi disimpan per browser karena hanya
 * memengaruhi tampilan, bukan data.
 */
export function useHiddenBranchVisibility() {
  const { user } = useAuth();
  const isSuperUser = Boolean(
    user && (user.role === 'Super User' || user.role === 'super_user')
  );
  const [showHidden, setShowHidden] = useState(false);

  useEffect(() => {
    try {
      setShowHidden(localStorage.getItem(STORAGE_KEY) === '1');
    } catch {
      // localStorage tidak tersedia; default sembunyikan.
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      setShowHidden(event.newValue === '1');
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const toggle = useCallback(() => {
    setShowHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Abaikan; state tetap berubah untuk sesi ini.
      }
      return next;
    });
  }, []);

  const isHidden = useCallback(
    (branch?: string | null) =>
      shouldHideHiddenBranch(branch, { isSuperUser, showHidden }),
    [isSuperUser, showHidden]
  );

  return {
    isSuperUser,
    showHidden: isSuperUser && showHidden,
    toggle,
    isHidden,
  };
}
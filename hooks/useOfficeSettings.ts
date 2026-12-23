'use client';

import { useState } from 'react';
import type { OfficeSettings } from '@/lib/types';
import { DEFAULT_OFFICE_SETTINGS, OFFICE_SETTINGS_KEY, normalizeOfficeSettings } from '@/lib/office-settings';

/** The page a booklet is set on, kept in this browser from one visit to the next. */
export function useOfficeSettings() {
  const [settings, setState] = useState<OfficeSettings>(() => {
    if (typeof window === 'undefined') return DEFAULT_OFFICE_SETTINGS;
    try {
      const stored = window.localStorage.getItem(OFFICE_SETTINGS_KEY);
      return stored ? normalizeOfficeSettings(JSON.parse(stored)) : DEFAULT_OFFICE_SETTINGS;
    } catch (error) {
      console.warn('Could not read the saved page settings:', error);
      return DEFAULT_OFFICE_SETTINGS;
    }
  });
  const setSettings = (next: OfficeSettings) => {
    setState(next);
    try { window.localStorage.setItem(OFFICE_SETTINGS_KEY, JSON.stringify(next)); }
    catch (error) { console.warn('Could not save the page settings:', error); }
  };
  return { settings, setSettings };
}

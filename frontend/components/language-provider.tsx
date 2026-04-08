"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import {
  APP_LANGUAGE_STORAGE_KEY,
  messages,
  parseLanguage,
  resolvePreferredLanguage,
  type AppLanguage,
  type AppMessages
} from "@/lib/i18n";

type LanguageContextValue = {
  language: AppLanguage;
  setLanguage: (next: AppLanguage) => void;
  text: AppMessages;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>("ko");

  useEffect(() => {
    const stored = parseLanguage(window.localStorage.getItem(APP_LANGUAGE_STORAGE_KEY));
    if (stored) {
      setLanguageState(stored);
      return;
    }
    setLanguageState(resolvePreferredLanguage(window.navigator.language));
  }, []);

  const setLanguage = (next: AppLanguage) => {
    setLanguageState(next);
    window.localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, next);
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      text: messages[language]
    }),
    [language]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return context;
}

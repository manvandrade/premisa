import { createContext, useContext, useEffect, type ReactNode } from 'react'
import {
  DEFAULT_LANGUAGE,
  resolveLanguage,
  setActiveLanguage,
  uiT,
  type SupportedLanguage,
  type UiMessageKey,
  type UiMessageVars,
} from '@/i18n'

const LanguageContext = createContext<SupportedLanguage>(DEFAULT_LANGUAGE)
const LANGUAGE_KEY = 'premisa-language'

export function readStoredLanguage(): SupportedLanguage {
  try {
    return resolveLanguage(sessionStorage.getItem(LANGUAGE_KEY))
  } catch {
    return DEFAULT_LANGUAGE
  }
}

export function LanguageProvider({ language, children }: { language?: unknown; children: ReactNode }) {
  const lang = resolveLanguage(language)
  useEffect(() => {
    setActiveLanguage(lang)
    document.documentElement.lang = lang
    try {
      sessionStorage.setItem(LANGUAGE_KEY, lang)
    } catch {
      // Private mode can block sessionStorage; the UI still follows the board language.
    }
  }, [lang])
  return <LanguageContext.Provider value={lang}>{children}</LanguageContext.Provider>
}

export function useLanguage(): SupportedLanguage {
  return useContext(LanguageContext)
}

export function useUi() {
  const lang = useLanguage()
  return {
    lang,
    t: (key: UiMessageKey, vars?: UiMessageVars) => uiT(lang, key, vars),
  }
}

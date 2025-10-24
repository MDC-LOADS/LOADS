import React from 'react'

type Lang = 'zh' | 'en'

type LangContextValue = {
  lang: Lang
  setLang: (lang: Lang) => void
  toggleLang: () => void
}

const LangContext = React.createContext<LangContextValue | null>(null)

function ensureLang(value: string | null | undefined): Lang {
  return value === 'en' ? 'en' : 'zh'
}

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = React.useState<Lang>(() => {
    try {
      return ensureLang(localStorage.getItem('ced-lang'))
    } catch {
      return 'zh'
    }
  })

  const setLang = React.useCallback((next: Lang) => {
    setLangState(next)
    try { localStorage.setItem('ced-lang', next) } catch {}
    try { document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en-US' } catch {}
    window.dispatchEvent(new CustomEvent('ced-lang-changed', { detail: next }))
  }, [])

  const toggleLang = React.useCallback(() => {
    setLang(prev => (prev === 'zh' ? 'en' : 'zh'))
  }, [setLang])

  React.useEffect(() => {
    try { document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en-US' } catch {}
  }, [lang])

  const value = React.useMemo<LangContextValue>(() => ({
    lang,
    setLang,
    toggleLang,
  }), [lang, setLang, toggleLang])

  return (
    <LangContext.Provider value={value}>
      {children}
    </LangContext.Provider>
  )
}

export function useLang() {
  const ctx = React.useContext(LangContext)
  if (!ctx) throw new Error('LangContext not found')
  return ctx
}

export function useI18n() {
  const { lang, setLang, toggleLang } = useLang()
  const t = React.useCallback((zh: string | React.ReactNode, en: string | React.ReactNode) => (
    lang === 'zh' ? zh : en
  ), [lang])
  return { lang, setLang, toggleLang, t }
}

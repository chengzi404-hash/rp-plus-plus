/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { parse } from 'yaml'
import type { Locale } from '../../shared/types'
import enSource from './i18n/en.yaml?raw'
import zhSource from './i18n/zh.yaml?raw'

const zh = parse(zhSource) as Record<string, string>
const en = parse(enSource) as Record<string, string>

const dictionaries: Record<Locale, Record<string, string>> = { zh, en }

export function translate(locale: Locale, key: string): string {
  return dictionaries[locale][key] ?? dictionaries.zh[key] ?? key
}

interface I18nValue {
  locale: Locale
  t: (key: string) => string
}

const I18nContext = createContext<I18nValue>({
  locale: 'zh',
  t: (key) => translate('zh', key)
})

export function I18nProvider({
  locale,
  children
}: {
  locale: Locale
  children: ReactNode
}): React.JSX.Element {
  const value = useMemo<I18nValue>(
    () => ({ locale, t: (key: string) => translate(locale, key) }),
    [locale]
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  return useContext(I18nContext)
}

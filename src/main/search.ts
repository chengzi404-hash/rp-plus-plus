import type { SearchProvider } from '../shared/types'

export interface SearchResult {
  title: string
  url: string
  snippet: string
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

const MAX_LIMIT = 10
const DEFAULT_LIMIT = 5
const SNIPPET_MAX = 400

function clampLimit(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_LIMIT
  return Math.min(MAX_LIMIT, Math.max(1, Math.round(value)))
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
}

function cleanText(raw: string): string {
  const withoutTags = raw.replace(/<[^>]*>/g, ' ')
  return decodeEntities(withoutTags).replace(/\s+/g, ' ').trim()
}

function truncate(text: string): string {
  return text.length > SNIPPET_MAX ? `${text.slice(0, SNIPPET_MAX)}…` : text
}

async function request(url: string, accept: string, cookie?: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: accept,
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      ...(cookie ? { Cookie: cookie } : {})
    },
    signal: AbortSignal.timeout(15000)
  })
  if (!response.ok) {
    throw new Error(`Search request failed: HTTP ${response.status}`)
  }
  return response.text()
}

async function fetchBaiduCookie(): Promise<string> {
  try {
    const response = await fetch('https://www.baidu.com/', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
      signal: AbortSignal.timeout(15000)
    })
    return response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ')
  } catch {
    return ''
  }
}

export function parseBing(xml: string, limit: number): SearchResult[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? []
  const results: SearchResult[] = []
  for (const item of items) {
    if (results.length >= limit) break
    const title = cleanText(readTag(item, 'title') ?? '')
    const url = decodeEntities((readTag(item, 'link') ?? '').trim())
    if (!title || !url) continue
    results.push({ title, url, snippet: truncate(cleanText(readTag(item, 'description') ?? '')) })
  }
  return results
}

function readTag(block: string, name: string): string | undefined {
  const cdata = new RegExp(`<${name}><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${name}>`).exec(block)
  if (cdata) return cdata[1]
  const plain = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(block)
  return plain?.[1]
}

export function parseBaidu(html: string, limit: number): SearchResult[] {
  const containerRe = /<div[^>]*class="[^"]*\bresult c-container\b[^"]*"[^>]*>/g
  const containers: { end: number; mu: string }[] = []
  let match: RegExpExecArray | null
  while ((match = containerRe.exec(html))) {
    const mu = /\bmu="([^"]+)"/.exec(match[0])?.[1] ?? ''
    containers.push({ end: containerRe.lastIndex, mu: decodeEntities(mu) })
  }

  const results: SearchResult[] = []
  const seen = new Set<string>()
  for (let index = 0; index < containers.length && results.length < limit; index += 1) {
    const block = html.slice(containers[index].end, containers[index + 1]?.end ?? html.length)
    const titleMatch = /<h3[^>]*>[\s\S]*?<!--s-text-->([\s\S]*?)<!--\/s-text-->/.exec(block)
    const title = titleMatch ? cleanText(titleMatch[1]) : ''
    const url = containers[index].mu
    if (!title || !url || seen.has(url)) continue
    seen.add(url)
    results.push({ title, url, snippet: truncate(baiduSnippet(block, title)) })
  }

  if (results.length > 0) return results

  const fallbackRe = /<h3[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g
  while ((match = fallbackRe.exec(html)) && results.length < limit) {
    const title = cleanText(match[2])
    const url = decodeEntities(match[1])
    if (!title || seen.has(url)) continue
    seen.add(url)
    results.push({ title, url, snippet: '' })
  }
  return results
}

function baiduSnippet(block: string, title: string): string {
  const seen = new Set<string>()
  const parts: string[] = []
  const textRe = /"text":"((?:[^"\\]|\\.)*)"/g
  let match: RegExpExecArray | null
  while ((match = textRe.exec(block))) {
    let raw = match[1]
    try {
      raw = JSON.parse(`"${raw}"`) as string
    } catch {
      // keep raw text when it is not a valid JSON string body
    }
    const text = cleanText(raw)
    if (!text || text === title || seen.has(text)) continue
    seen.add(text)
    parts.push(text)
  }
  return parts.join(' ')
}

function duckUrl(href: string): string {
  try {
    const parsed = new URL(href, 'https://duckduckgo.com')
    const target = parsed.searchParams.get('uddg')
    return target ?? href
  } catch {
    return href
  }
}

export function parseDuckDuckGo(html: string, limit: number): SearchResult[] {
  const results: SearchResult[] = []
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/g
  let current: SearchResult | null = null
  let match: RegExpExecArray | null
  while ((match = anchorRe.exec(html)) && results.length < limit) {
    const attrs = match[1]
    const className = /class="([^"]*)"/.exec(attrs)?.[1] ?? ''
    if (/\bresult__a\b/.test(className)) {
      const href = /href="([^"]*)"/.exec(attrs)?.[1] ?? ''
      const title = cleanText(match[2])
      if (!href || !title) {
        current = null
        continue
      }
      current = { title, url: duckUrl(decodeEntities(href)), snippet: '' }
      results.push(current)
    } else if (current && /\bresult__snippet\b/.test(className)) {
      current.snippet = truncate(cleanText(match[2]))
      current = null
    }
  }
  if (results.length > 0) return results
  return parseDuckDuckGoLite(html, limit)
}

function parseDuckDuckGoLite(html: string, limit: number): SearchResult[] {
  const results: SearchResult[] = []
  const linkRe = /<a\b([^>]*class="[^"]*\bresult-link\b[^"]*"[^>]*)>([\s\S]*?)<\/a>/g
  let match: RegExpExecArray | null
  while ((match = linkRe.exec(html)) && results.length < limit) {
    const href = /href="([^"]*)"/.exec(match[1])?.[1] ?? ''
    const title = cleanText(match[2])
    if (!href || !title) continue
    results.push({ title, url: duckUrl(decodeEntities(href)), snippet: '' })
  }
  const snippetRe = /<td[^>]*class="[^"]*\bresult-snippet\b[^"]*"[^>]*>([\s\S]*?)<\/td>/g
  const snippets = [...html.matchAll(snippetRe)].map((entry) => truncate(cleanText(entry[1])))
  results.forEach((result, index) => {
    if (snippets[index]) result.snippet = snippets[index]
  })
  return results
}

export async function webSearch(
  query: string,
  provider: SearchProvider,
  limit?: number
): Promise<SearchResult[]> {
  const count = clampLimit(limit)
  const engine = encodeURIComponent(query)
  if (provider === 'bing') {
    const xml = await request(
      `https://www.bing.com/search?q=${engine}&format=rss&count=${count}`,
      'application/rss+xml, application/xml, text/xml'
    )
    return parseBing(xml, count)
  }
  if (provider === 'baidu') {
    const cookie = await fetchBaiduCookie()
    const html = await request(
      `https://www.baidu.com/s?ie=utf-8&wd=${engine}&rn=10`,
      'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      cookie
    )
    return parseBaidu(html, count)
  }
  const accept = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
  try {
    const html = await request(`https://html.duckduckgo.com/html/?q=${engine}`, accept)
    return parseDuckDuckGo(html, count)
  } catch {
    const html = await request(`https://lite.duckduckgo.com/lite/?q=${engine}`, accept)
    return parseDuckDuckGo(html, count)
  }
}

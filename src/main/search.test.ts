import { describe, expect, it } from 'vitest'
import { parseBaidu, parseBing, parseDuckDuckGo } from './search'

describe('parseBing', () => {
  const xml = `<?xml version="1.0" encoding="utf-8" ?><rss version="2.0"><channel>
    <item>
      <title>Electron &amp; TypeScript</title>
      <link>https://www.electronjs.org/blog/typescript</link>
      <description>Learn how to use &lt;TypeScript&gt; with Electron.</description>
    </item>
    <item>
      <title><![CDATA[Second result]]></title>
      <link>https://example.com/second</link>
      <description><![CDATA[A second snippet]]></description>
    </item>
  </channel></rss>`

  it('extracts title, url and decoded snippet from RSS items', () => {
    const results = parseBing(xml, 5)
    expect(results).toHaveLength(2)
    expect(results[0]).toEqual({
      title: 'Electron & TypeScript',
      url: 'https://www.electronjs.org/blog/typescript',
      snippet: 'Learn how to use <TypeScript> with Electron.'
    })
    expect(results[1].title).toBe('Second result')
    expect(results[1].url).toBe('https://example.com/second')
  })

  it('respects the limit', () => {
    expect(parseBing(xml, 1)).toHaveLength(1)
  })

  it('returns an empty list when there are no items', () => {
    expect(parseBing('<rss><channel></channel></rss>', 5)).toEqual([])
  })
})

describe('parseBaidu', () => {
  const container = (id: string, mu: string, title: string, snippet: string): string =>
    `<div class="result c-container xpath-log new-pmd"
      id="${id}"
      mu="${mu}"
      data-op="{'y':'7B7F77E7'}"
    >
      <h3 class="cosc-title"><a href="http://www.baidu.com/link?url=redir"><span><span
        class="tts-b-hl"><!--s-text-->${title}<!--/s-text--></span></span></a></h3>
      <div class="cos-row" data-sanssr-cmpt="card/www-summary"><!--s-data:{"summaryData":{"generalLines":[{"prefixTime":"2026年3月12日","data":[{"text":"${snippet}"}],"clamp":2}]}}--></div>
    </div>`

  const html = `${container(
    '3',
    'https://www.electronjs.org/zh/blog/typescript/',
    '宣布<em>Electron</em> 中的 <em>TypeScript</em> 支持',
    'TypeScript 增强的 JavaScript。'
  )}${container(
    '4',
    'https://blog.csdn.net/x/article/details/1',
    'CSDN 教程',
    '一个基于 TypeScript 的示例。'
  )}`

  it('uses the mu attribute as the real url and strips highlight tags', () => {
    const results = parseBaidu(html, 5)
    expect(results).toHaveLength(2)
    expect(results[0].url).toBe('https://www.electronjs.org/zh/blog/typescript/')
    expect(results[0].title).toBe('宣布 Electron 中的 TypeScript 支持')
    expect(results[0].snippet).toContain('TypeScript 增强的 JavaScript。')
  })

  it('respects the limit', () => {
    expect(parseBaidu(html, 1)).toHaveLength(1)
  })

  it('falls back to h3 anchors when no c-container blocks are present', () => {
    const fallback = '<h3><a href="http://www.baidu.com/link?url=abc">直接结果</a></h3>'
    const results = parseBaidu(fallback, 5)
    expect(results).toEqual([
      { title: '直接结果', url: 'http://www.baidu.com/link?url=abc', snippet: '' }
    ])
  })
})

describe('parseDuckDuckGo', () => {
  const html = `
    <div class="result results_links">
      <a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.electronjs.org%2F&amp;rut=abc">Electron</a>
      <a class="result__snippet" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.electronjs.org%2F">Build cross-platform desktop apps</a>
    </div>
    <div class="result results_links">
      <a rel="nofollow" class="result__a" href="https://example.com/plain">Example</a>
      <a class="result__snippet">A plain snippet</a>
    </div>`

  it('decodes uddg redirect links and pairs titles with snippets', () => {
    const results = parseDuckDuckGo(html, 5)
    expect(results).toHaveLength(2)
    expect(results[0]).toEqual({
      title: 'Electron',
      url: 'https://www.electronjs.org/',
      snippet: 'Build cross-platform desktop apps'
    })
    expect(results[1]).toEqual({
      title: 'Example',
      url: 'https://example.com/plain',
      snippet: 'A plain snippet'
    })
  })

  it('respects the limit', () => {
    expect(parseDuckDuckGo(html, 1)).toHaveLength(1)
  })

  it('falls back to the lite layout', () => {
    const lite = `
      <table>
        <tr><td><a class="result-link" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa">Alpha</a></td></tr>
        <tr><td class="result-snippet">Alpha snippet</td></tr>
        <tr><td><a class="result-link" href="https://example.com/b">Beta</a></td></tr>
        <tr><td class="result-snippet">Beta snippet</td></tr>
      </table>`
    expect(parseDuckDuckGo(lite, 5)).toEqual([
      { title: 'Alpha', url: 'https://example.com/a', snippet: 'Alpha snippet' },
      { title: 'Beta', url: 'https://example.com/b', snippet: 'Beta snippet' }
    ])
  })

  it('returns an empty list for a page without results', () => {
    expect(parseDuckDuckGo('<html><body>no results</body></html>', 5)).toEqual([])
  })
})

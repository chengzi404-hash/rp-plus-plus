import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import mammoth from 'mammoth'
import { extractText } from 'unpdf'
import WordExtractor from 'word-extractor'
import * as XLSX from 'xlsx'

export const IMAGE_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}

export const DOCUMENT_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.docm',
  '.ppt',
  '.pptx',
  '.pptm',
  '.xls',
  '.xlsx',
  '.xlsm'
])

export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024

export async function extractDocumentText(filePath: string): Promise<string> {
  const extension = extname(filePath).toLowerCase()
  if (extension === '.ppt') {
    return '[Legacy .ppt files are not supported. Convert the presentation to .pptx.]'
  }

  const data = new Uint8Array(await readFile(filePath))

  switch (extension) {
    case '.pdf':
      return extractPdf(data)
    case '.docx':
    case '.docm':
      return extractDocx(data)
    case '.doc':
      return extractDoc(filePath)
    case '.pptx':
    case '.pptm':
      return extractPptx(data)
    case '.xlsx':
    case '.xls':
    case '.xlsm':
      return extractSpreadsheet(data)
    default:
      return ''
  }
}

async function extractPdf(data: Uint8Array): Promise<string> {
  const result = await extractText(data, { mergePages: false })
  const pages = Array.isArray(result.text) ? result.text : [result.text]
  return pages
    .map((page, index) => {
      const text = page.trim()
      if (!text) return ''
      return result.totalPages > 1 ? `[Page ${index + 1}/${result.totalPages}]\n${text}` : text
    })
    .filter(Boolean)
    .join('\n\n')
}

async function extractDocx(data: Uint8Array): Promise<string> {
  const result = await mammoth.extractRawText({ buffer: Buffer.from(data) })
  return result.value
}

async function extractDoc(filePath: string): Promise<string> {
  const document = await new WordExtractor().extract(filePath)
  return document.getBody()
}

function extractPptx(data: Uint8Array): string {
  const files = unzipSync(data)
  const slides = Object.keys(files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => slideNumber(a) - slideNumber(b))

  const parts: string[] = []
  for (const name of slides) {
    const text = extractSlideText(strFromU8(files[name]))
    if (text) parts.push(`[Slide ${slideNumber(name)}]\n${text}`)
  }
  return parts.join('\n\n')
}

function slideNumber(name: string): number {
  const match = /slide(\d+)\.xml$/.exec(name)
  return match ? Number(match[1]) : 0
}

function extractSlideText(xml: string): string {
  const paragraphs = [...xml.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)]
    .map((match) => collectRuns(match[0]).trim())
    .filter(Boolean)
  const lines = paragraphs.length > 0 ? paragraphs : [collectRuns(xml).trim()]
  return lines.filter(Boolean).join('\n')
}

function collectRuns(xml: string): string {
  return [...xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
    .map((match) => decodeXml(match[1]))
    .join('')
}

function extractSpreadsheet(data: Uint8Array): string {
  const workbook = XLSX.read(data, { type: 'array' })
  const parts: string[] = []
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name]
    if (!sheet) continue
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim()
    if (csv) parts.push(`[Sheet: ${name}]\n${csv}`)
  }
  return parts.join('\n\n')
}

function decodeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

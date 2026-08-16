import { readFileSync } from 'fs'
import pdfParse from 'pdf-parse'
import mammoth from 'mammoth'

// 根据扩展名解析文件内容为纯文本
export async function parseFileContent(filePath: string): Promise<string> {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? ''
  const buffer = readFileSync(filePath)

  switch (ext) {
    case 'pdf': {
      const data = await pdfParse(buffer)
      return data.text.trim()
    }
    case 'docx': {
      const result = await mammoth.extractRawText({ buffer })
      return result.value.trim()
    }
    case 'md':
    case 'markdown':
    case 'txt': {
      return buffer.toString('utf-8')
    }
    default:
      throw new Error(`不支持的文件格式 .${ext}，请使用 PDF / Word(.docx) / Markdown / 纯文本`)
  }
}

export const FILE_FILTERS = [
  { name: '简历/面经文件', extensions: ['pdf', 'docx', 'md', 'markdown', 'txt'] }
]

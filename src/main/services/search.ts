import { getConfig } from './config'

export interface SearchResult {
  title: string
  url: string
  content: string
  score?: number
}

// 调用 Tavily 搜索 API，抓取公司/岗位的网络评价
export async function searchCompany(query: string): Promise<SearchResult[]> {
  const config = getConfig()
  if (!config.searchApiKey) {
    // 未配置搜索 Key 时静默跳过搜索（Offer 评分仍可基于已知信息评估）
    return []
  }

  const resp = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: config.searchApiKey,
      query,
      max_results: 5,
      search_depth: 'basic'
    })
  })

  if (!resp.ok) {
    const text = await resp.text()
    throw new Error(`搜索 API 错误 (${resp.status}): ${text}`)
  }

  const data = await resp.json()
  return ((data.results ?? []) as SearchResult[]).map((r) => ({
    title: r.title,
    url: r.url,
    content: r.content,
    score: r.score
  }))
}

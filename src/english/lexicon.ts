import { practiceVariant } from './contexts'
export type Meaning = [part: string, chinese: string, context?: string, phonetic?: string]
export type Entry = [headword: string, phonetic: string, senses: Meaning[]]
export const parts: Record<string, string> = {
  n: '名词',
  v: '动词',
  adj: '形容词',
  adv: '副词',
  prep: '介词',
  conj: '连词',
  int: '感叹词',
  pron: '代词',
  num: '数词'
}
export function shuffle<T>(list: T[], random = Math.random) {
  const items = list.slice()
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[items[i], items[j]] = [items[j]!, items[i]!]
  }
  return items
}
const glosses = (meaning: string) =>
  meaning
    .replace(/（[^）]*）/g, '')
    .split(/[，、；]/)
    .map((s) => s.replace(/[的地…]/g, '').trim())
    .filter(Boolean)
const aliases = [
  '增加 增长 上升 提高 增强 增进 上涨 提升 增加量',
  '减少 下降 降低 减小 减少量 减轻 缩小 衰退 下跌',
  '获得 得到 取得 赢得 争取到 拥有 获取 收到',
  '困难 障碍 难题 问题 困境 麻烦 挑战 阻碍',
  '研究 探究 探索 调查 考察 考查 观察 分析 查明',
  '检查 检查一下 核对 查验 核实 证实 检验 证明 验证',
  '重视 珍视 欣赏 赏识 珍惜 尊重',
  '判断 评价 估算 估量 评估 评定 评审 估计',
  '进行 实施 实行 开展 执行 实践 实现',
  '表明 指出 说明 表示 显示 阐明 展示 展现 揭示',
  '允许 同意 接受 准许 赞同 允许 批准 认可',
  '反对 拒绝 否定 婉拒 否认 驳回 拒绝接受',
  '重要 关键 重大 显著 明显 必要 至关重要 主要',
  '方法 方式 手段 办法 途径 技巧',
  '接近 临近 靠近 逼近 附近 靠拢',
  '相当 非常 十分 极其 特别 很 格外 尤其',
  '支持 维持 维系 保持 保留 维护 保持 保护 支撑',
  '目标 意图 目的 宗旨 打算',
  '结果 效果 影响 作用 后果 成果 效应',
  '开始 发起 创立 开端 开始着手 着手',
  '结束 终止 完成 终结 结束 完结 实现'
].map((row) => row.split(' '))
const family = new Map(aliases.flatMap((words, i) => words.map((w) => [w, i] as const)))
function overlaps(a: string[], b: string[]) {
  return a.some((left) =>
    b.some(
      (right) =>
        left === right ||
        (left.length > 1 && right.length > 1 && (left.includes(right) || right.includes(left))) ||
        (family.has(left) && family.get(left) === family.get(right))
    )
  )
}
type Candidate = { cn: string; head: string; meanings: string[] }
export class Lexicon {
  readonly byId: Map<string, Entry>
  readonly ids: string[]
  private groups = new Map<string, Candidate[]>()
  private edited = new Map<string, Candidate[]>()
  private candidates: Candidate[] = []
  constructor(readonly entries: Entry[]) {
    this.byId = new Map(entries.map((row) => [row[0], row]))
    this.ids = entries.map((row) => row[0])
    for (const [head, , senses] of entries) {
      const meanings = senses.flatMap((sense) => glosses(sense[1]))
      for (const [part, cn, phrase] of senses) {
        const bucket = this.groups.get(part) ?? []
        const item = { head, cn, meanings }
        bucket.push(item)
        this.groups.set(part, bucket)
        if (phrase && !cn.includes('（')) {
          const curated = this.edited.get(part) ?? []
          curated.push(item)
          this.edited.set(part, curated)
        }
        this.candidates.push(item)
      }
    }
  }
  at(id: string) {
    const row = this.byId.get(id)
    if (!row) throw new Error('词库中找不到这个词，请更新到新版本。')
    return row
  }
  choices(id: string, index: number, random = Math.random) {
    const senses = this.at(id)[2]
    const [part, cn] = senses[index]!
    const custom = practiceVariant(id, index)
    if (custom) return shuffle([cn, ...shuffle(custom.slice(3), random).slice(0, 3)], random)
    const blocked = senses.flatMap((sense) => glosses(sense[1]))
    const used = new Set([id])
    const result = [cn]
    const choose = (cards: Candidate[], similar: boolean) => {
      const start = Math.floor(random() * cards.length)
      for (let i = 0; i < cards.length && result.length < 4; i++) {
        const card = cards[(start + i) % cards.length]!
        if (used.has(card.head) || result.includes(card.cn)) continue
        if (
          similar &&
          (Math.abs(cn.length - card.cn.length) > 3 || cn.includes('，') !== card.cn.includes('，'))
        )
          continue
        if (overlaps(blocked, card.meanings)) continue
        result.push(card.cn)
        used.add(card.head)
        blocked.push(...glosses(card.cn))
      }
    }
    const pool = this.groups.get(part) ?? []
    const curated = this.edited.get(part) ?? []
    if (curated.length > 16) choose(curated, true)
    if (result.length < 4) choose(pool, true)
    if (result.length < 4 && curated.length > 16) choose(curated, false)
    if (result.length < 4) choose(pool, false)
    if (result.length < 4) choose(this.candidates, false)
    return shuffle(result, random)
  }
}

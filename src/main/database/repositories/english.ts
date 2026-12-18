import { eq } from 'drizzle-orm'
import { englishSchema, combineEnglish } from '../../../domain/english-progress'
import type { EnglishProgress } from '../../../shared/english'
import { equal } from '../../../sync/engine'
import type { WorkbenchDatabase } from '../db'
import { appSettings } from '../schema'

const key = 'research.english.cet6.v1'
export class EnglishRepository {
  constructor(private db: WorkbenchDatabase) {}
  read(): EnglishProgress | null {
    const row = this.db.select().from(appSettings).where(eq(appSettings.key, key)).get()
    return row ? englishSchema.parse(JSON.parse(row.value)) : null
  }
  save(next: EnglishProgress, original?: EnglishProgress | null) {
    let result = englishSchema.parse(next)
    if (original !== undefined) {
      const current = this.read()
      if (current && !equal(current, original) && !equal(current, result))
        result = combineEnglish(original, current, result)
    }
    const value = JSON.stringify(result)
    this.db
      .insert(appSettings)
      .values({ key, value })
      .onConflictDoUpdate({ target: appSettings.key, set: { value } })
      .run()
    return result
  }
}

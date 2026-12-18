import { DomainError } from '../../domain/errors'

export class VerificationRequired extends DomainError {
  constructor(message = '网站需要验证，请打开投稿网站完成验证后再次更新。') { super('FORBIDDEN', message) }
}

export type IdPrefix = 'book' | 'page' | 'text' | 'stroke' | (string & {})
export type IdGenerator = (prefix?: IdPrefix) => string

let fallbackCounter = 0

function fallbackRandomId(): string {
  fallbackCounter += 1
  const randomValues = new Uint32Array(2)

  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(randomValues)
  } else {
    randomValues[0] = Math.floor(Math.random() * 0xffffffff)
    randomValues[1] = Math.floor(Math.random() * 0xffffffff)
  }

  return [
    Date.now().toString(36),
    fallbackCounter.toString(36),
    randomValues[0].toString(36),
    randomValues[1].toString(36),
  ].join('-')
}

export const createStableId: IdGenerator = (prefix = 'id') => {
  const value = globalThis.crypto?.randomUUID?.() ?? fallbackRandomId()
  return `${prefix}_${value}`
}

export function createIdGenerator(
  randomUuid: () => string = () =>
    globalThis.crypto?.randomUUID?.() ?? fallbackRandomId(),
): IdGenerator {
  return (prefix = 'id') => `${prefix}_${randomUuid()}`
}

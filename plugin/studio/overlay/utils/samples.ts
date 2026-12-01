/** Observations during this workbench session, capped across both series and points. */
const series = new Map<string, { at: number; point: unknown }[]>()
export function samples<T>(key: string, at: number, point: T): T[] {
  if (!series.has(key) && series.size >= 128) series.delete(series.keys().next().value!)
  const data = series.get(key) ?? []
  if (data.at(-1)?.at === at) data.pop()
  data.push({ at, point })
  if (data.length > 18) data.shift()
  series.set(key, data)
  return data.map((d) => d.point as T)
}

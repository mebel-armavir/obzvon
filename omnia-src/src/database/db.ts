import { openDB, type IDBPDatabase } from 'idb'

const DB_NAME = 'omnia'
const VERSION = 1

let dbp: Promise<IDBPDatabase> | null = null

export function db() {
  if (!dbp) {
    dbp = openDB(DB_NAME, VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv')
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs')
      },
    })
  }
  return dbp
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  return (await db()).get('kv', key)
}
export async function kvSet<T>(key: string, value: T) {
  await (await db()).put('kv', value, key)
}
export async function blobGet(key: string): Promise<Blob | undefined> {
  return (await db()).get('blobs', key)
}
export async function blobSet(key: string, value: Blob) {
  await (await db()).put('blobs', value, key)
}
export async function blobDel(key: string) {
  await (await db()).delete('blobs', key)
}
export async function kvDel(key: string) {
  await (await db()).delete('kv', key)
}

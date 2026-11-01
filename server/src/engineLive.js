// What the background engine is doing right now (lanes reading pages, server searches running). The engine keeps
// it in memory; with several web processes (roles.js) it also writes it to the database every 2 s, and a web
// process reads that copy.
import { col } from './db.js';
import { isEngine } from './roles.js';
import { serverReaderLanes, serverReaderNow } from './serverReader.js';
import { serverCollectorActiveCount, serverCollectorLanes } from './adlibCollector.js';

const ID = 'engineLive';
const EMPTY = { readerNow: [], readerLanes: 0, collectingNow: 0, collectLanes: 0 };
const local = () => ({ readerNow: serverReaderNow(), readerLanes: serverReaderLanes(), collectingNow: serverCollectorActiveCount(), collectLanes: serverCollectorLanes() });

/** The engine: write the current state (index.js, every 2 s). */
export const publishEngineLive = () => col('settings').updateOne({ _id: ID }, { $set: { ...local(), at: new Date() } }, { upsert: true });

let cache = null;
let cacheAt = 0;
/** { readerNow: [{ lane, page, ip, sec }], readerLanes, collectingNow } */
export async function engineLive() {
  if (isEngine()) return local();
  if (Date.now() - cacheAt > 1500) {
    cache = await col('settings').findOne({ _id: ID });
    cacheAt = Date.now();
  }
  // an old copy = the engine is not running: show nothing rather than lanes that stopped long ago
  if (!cache?.at || Date.now() - new Date(cache.at).getTime() > 15000) return EMPTY;
  const since = Math.round((Date.now() - new Date(cache.at).getTime()) / 1000);
  return {
    readerNow: (cache.readerNow || []).map((x) => ({ ...x, sec: x.sec == null ? null : x.sec + since })),
    readerLanes: cache.readerLanes || 0,
    collectingNow: cache.collectingNow || 0,
    collectLanes: cache.collectLanes || 0,
  };
}

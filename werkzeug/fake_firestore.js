const L = {}; let n = 0;
window.__fsNotify = (id, payload) => { const l = L[id]; if (l) l(payload); };
export const initializeFirestore = () => ({});
export const getFirestore = () => ({});
export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});
export function doc(base, ...segs) { return { path: (base.path ? base.path + "/" : "") + segs.join("/"), id: segs.at(-1), type: "doc" }; }
export function collection(base, name) { return { path: base.path + "/" + name, type: "col" }; }
export async function setDoc(ref, data, opts) { await window.__fsSet(ref.path, JSON.stringify(data), JSON.stringify(opts || null)); }
export async function getDocs(col) {
  const r = JSON.parse(await window.__fsGet(col.path));
  return { docs: r.map(d => ({ id: d.id, ref: { path: col.path + "/" + d.id }, data: () => d.data })) };
}
export function writeBatch() { const ops = []; return { delete(ref) { ops.push(ref.path); }, async commit() { for (const p of ops) await window.__fsDel(p); } }; }
export function onSnapshot(ref, a, b, c) {
  const cb = typeof a === "function" ? a : b;
  const id = "l" + (n++);
  L[id] = payload => {
    const d = JSON.parse(payload);
    if (ref.type === "doc") cb({ exists: () => d !== null, data: () => d, metadata: { fromCache: false } });
    else cb({ docs: d.map(x => ({ id: x.id, data: () => x.data })), metadata: { fromCache: false } });
  };
  window.__fsListen(ref.path, ref.type, id);
  return () => { delete L[id]; };
}

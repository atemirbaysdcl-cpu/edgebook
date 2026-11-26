// Screenshots are kept in this browser first, so they show instantly and survive going offline.
const DB = 'edgebook-blobs', STORE = 'blobs';
let dbPromise;

function open() {
  return dbPromise || (dbPromise = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
}
async function run(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => res(req.result);
    tx.onerror = () => rej(tx.error);
  });
}
export const putBlob = (path, blob) => run('readwrite', s => s.put(blob, path));
export const getBlob = path => run('readonly', s => s.get(path));
export const delBlob = path => run('readwrite', s => s.delete(path));

// Shrinks a screenshot to a sensible size before it is stored.
export async function compressImage(file, maxSide = 1800, quality = 0.82) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise(res => canvas.toBlob(res, 'image/jpeg', quality));
}

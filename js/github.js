// The only file that talks to GitHub. Data lives in a private repo, read and written through its Contents API.
const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const encodePath = p => p.split('/').map(encodeURIComponent).join('/');
const url = (c, path) => `${API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${encodePath(path)}`;

async function call(c, target, opts = {}, accept = 'application/vnd.github+json') {
  let res;
  try {
    res = await fetch(target, {
      cache: 'no-store', ...opts,
      headers: { Authorization: `Bearer ${c.token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) },
    });
  } catch { throw new GitHubError(0, 'No connection to GitHub'); }
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).message || msg; } catch { /* keep statusText */ }
    throw new GitHubError(res.status, msg);
  }
  return res;
}

export const bytesToBase64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

// Refuses a public repo: the journal must never end up readable by everyone.
export async function checkRepo(c) {
  const res = await call(c, `${API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`);
  const info = await res.json();
  if (!info.private) throw new GitHubError(400, 'This repository is public. Make it private first.');
  if (info.permissions && !info.permissions.push) throw new GitHubError(403, 'This key can read the repository but not write to it.');
  return info;
}

export async function getSha(c, path) {
  try { return (await (await call(c, url(c, path))).json()).sha; }
  catch (e) { if (e.status === 404) return null; throw e; }
}

// Returns { sha, text }, or null if the file doesn't exist yet.
export async function getText(c, path) {
  const sha = await getSha(c, path);
  if (!sha) return null;
  return { sha, text: await (await call(c, url(c, path), {}, 'application/vnd.github.raw+json')).text() };
}

export const getBlob = async (c, path) => (await call(c, url(c, path), {}, 'application/vnd.github.raw+json')).blob();

export function putBase64(c, path, content, sha, message) {
  const body = { message, content };
  if (sha) body.sha = sha;
  return call(c, url(c, path), { method: 'PUT', body: JSON.stringify(body) });
}
export const putText = (c, path, text, sha, message) => putBase64(c, path, bytesToBase64(new TextEncoder().encode(text)), sha, message);

export async function deleteFile(c, path, message) {
  const sha = await getSha(c, path);
  if (sha) await call(c, url(c, path), { method: 'DELETE', body: JSON.stringify({ message, sha }) });
}

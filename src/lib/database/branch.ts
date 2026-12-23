import Dexie from 'dexie';

const key = 'pocketbill.branch';
const prefix = 'PocketBillDB:';
export const validCode = (code: string) => /^[A-Z][A-Z0-9]{1,9}$/.test(code);
function readCode() {
  if (typeof window === 'undefined') return 'MAIN';
  const code = window.sessionStorage.getItem(key);
  return code && validCode(code) ? code : 'MAIN';
}

export const branch = readCode();
export const scoped = (name: string) => branch === 'MAIN' ? name : name + ':' + branch;

export async function branchCodes() {
  const names = await Dexie.getDatabaseNames();
  return [...new Set(['MAIN', branch, ...names.filter(n => n.startsWith(prefix))
    .map(n => n.slice(prefix.length)).filter(validCode).sort()])];
}

export function switchBranch(code: string) {
  if (!validCode(code) || code === branch) return;
  sessionStorage.setItem(key, code);
  location.reload();
}

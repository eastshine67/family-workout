export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const LS_KEY = 'fw.firebaseConfig';

/**
 * Firebase 콘솔의 설정값을 그대로 붙여넣어도 읽는다.
 * JSON 또는 `const firebaseConfig = { apiKey: "...", ... }` 형태 모두 허용.
 */
export function parseFirebaseConfig(text: string | undefined | null): FirebaseWebConfig | null {
  if (!text) return null;
  const t = text.trim();
  if (!t) return null;
  let obj: Record<string, string> = {};
  try {
    const j = JSON.parse(t);
    if (j && typeof j === 'object') obj = j as Record<string, string>;
  } catch {
    const re = /["']?([A-Za-z]+)["']?\s*:\s*["']([^"']+)["']/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) obj[m[1]] = m[2];
  }
  if (!obj.apiKey || !obj.projectId || !obj.appId) return null;
  return {
    apiKey: obj.apiKey,
    authDomain: obj.authDomain || `${obj.projectId}.firebaseapp.com`,
    projectId: obj.projectId,
    appId: obj.appId,
    storageBucket: obj.storageBucket,
    messagingSenderId: obj.messagingSenderId
  };
}

export const envConfig = parseFirebaseConfig(import.meta.env.VITE_FIREBASE_CONFIG as string | undefined);

export function getFirebaseConfig(): FirebaseWebConfig | null {
  if (envConfig) return envConfig;
  try {
    return parseFirebaseConfig(localStorage.getItem(LS_KEY));
  } catch {
    return null;
  }
}

export function saveFirebaseConfigText(text: string): boolean {
  const parsed = parseFirebaseConfig(text);
  if (!parsed) return false;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(parsed));
    return true;
  } catch {
    return false;
  }
}

export function clearFirebaseConfig() {
  try {
    localStorage.removeItem(LS_KEY);
  } catch {
    /* noop */
  }
}

export const isDemoBuild = import.meta.env.VITE_DEMO === '1';

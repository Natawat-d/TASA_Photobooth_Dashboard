import { google } from "googleapis";

const CACHE_TTL_MS = 30_000;
const FOLDER_MIME = "application/vnd.google-apps.folder";

type Folder = { id: string; name: string; link: string };
let cache: { folders: Folder[]; fetchedAt: number } | null = null;

function getDriveAuth() {
  const b64 = process.env.GOOGLE_SERVICE_ACCOUNT_BASE64;
  if (!b64) throw new Error("GOOGLE_SERVICE_ACCOUNT_BASE64 is not set");
  const creds = JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as {
    client_email: string;
    private_key: string;
  };
  return new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });
}

async function listFolders(fresh: boolean): Promise<Folder[]> {
  const parentId = process.env.DRIVE_PARENT_FOLDER_ID;
  if (!parentId) return [];

  const now = Date.now();
  if (!fresh && cache && now - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.folders;
  }

  const drive = google.drive({ version: "v3", auth: getDriveAuth() });
  const folders: Folder[] = [];
  let pageToken: string | undefined;
  do {
    const res = await drive.files.list({
      q: `'${parentId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
      fields: "nextPageToken, files(id, name, webViewLink)",
      pageSize: 1000,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    for (const f of res.data.files ?? []) {
      folders.push({
        id: f.id ?? "",
        name: f.name ?? "",
        link: f.webViewLink ?? `https://drive.google.com/drive/folders/${f.id}`,
      });
    }
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  cache = { folders, fetchedAt: now };
  return folders;
}

export type FolderMatch = { folderName: string; link: string };

/**
 * Find the Drive subfolder whose name best matches the customer name.
 * Scoring: exact > folder contains name > name contains folder > shared words.
 */
export async function findCustomerFolder(name: string, fresh = false): Promise<FolderMatch | null> {
  const q = name.trim().toLowerCase();
  if (q.length < 2) return null;

  const folders = await listFolders(fresh);
  const qTokens = new Set(q.split(/\s+/).filter(Boolean));

  let best: { score: number; folder: Folder } | null = null;
  for (const folder of folders) {
    const fn = folder.name.trim().toLowerCase();
    if (!fn) continue;

    let score = 0;
    if (fn === q) score = 100;
    else if (fn.includes(q)) score = 80;
    else if (q.includes(fn)) score = 70;
    else {
      const overlap = fn.split(/\s+/).filter((t) => qTokens.has(t)).length;
      if (overlap > 0) score = 40 + overlap;
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { score, folder };
    }
  }

  return best ? { folderName: best.folder.name, link: best.folder.link } : null;
}

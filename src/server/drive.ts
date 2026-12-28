import crypto from 'node:crypto';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
const DEFAULT_FOLDER_NAME = 'GATE CS Mock Papers';

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  webViewLink?: string;
  createdTime?: string;
  modifiedTime?: string;
  parents?: string[];
}

export async function ensureDriveFolder(
  accessToken: string,
  preferredFolderId?: string,
): Promise<{ id: string; name: string }> {
  if (preferredFolderId && /^[a-zA-Z0-9_-]+$/.test(preferredFolderId)) {
    const check = await fetch(
      `${DRIVE_API}/files/${encodeURIComponent(preferredFolderId)}?fields=id,name,mimeType,trashed`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (check.ok) {
      const data = (await check.json()) as {
        id: string;
        name: string;
        mimeType: string;
        trashed?: boolean;
      };
      if (data.mimeType === 'application/vnd.google-apps.folder' && !data.trashed) {
        return { id: data.id, name: data.name };
      }
    }
  }

  const query = encodeURIComponent(
    `name = '${DEFAULT_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const searchRes = await fetch(
    `${DRIVE_API}/files?q=${query}&fields=files(id,name)&pageSize=1`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );

  if (!searchRes.ok) {
    const errText = await searchRes.text();
    throw new Error(`Google Drive folder lookup failed (${searchRes.status}): ${errText}`);
  }

  const searchData = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0];
  }

  const createRes = await fetch(`${DRIVE_API}/files?fields=id,name`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: DEFAULT_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Google Drive folder creation failed (${createRes.status}): ${errText}`);
  }

  return (await createRes.json()) as { id: string; name: string };
}

export async function uploadPdfToDrive(
  accessToken: string,
  fileName: string,
  pdfBuffer: Buffer,
  folderId: string,
): Promise<DriveFileMeta> {
  const boundary = `gate_boundary_${crypto.randomBytes(12).toString('hex')}`;
  const metadata = JSON.stringify({
    name: fileName,
    mimeType: 'application/pdf',
    parents: [folderId],
  });

  const prefix = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${metadata}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/pdf\r\n\r\n`,
    'utf-8',
  );
  const suffix = Buffer.from(`\r\n--${boundary}--`, 'utf-8');
  const body = Buffer.concat([prefix, pdfBuffer, suffix]);

  const res = await fetch(
    `${DRIVE_UPLOAD_API}&fields=id,name,mimeType,size,webViewLink,createdTime`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'Content-Length': String(body.length),
      },
      body,
    },
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive upload failed (${res.status}): ${errText}`);
  }

  return (await res.json()) as DriveFileMeta;
}

export async function listDrivePdfFiles(accessToken: string): Promise<DriveFileMeta[]> {
  const query = encodeURIComponent(`mimeType = 'application/pdf' and trashed = false`);
  const res = await fetch(
    `${DRIVE_API}/files?q=${query}&fields=files(id,name,mimeType,size,webViewLink,createdTime,modifiedTime,parents)&orderBy=modifiedTime%20desc&pageSize=50`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive listing failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { files?: DriveFileMeta[] };
  return data.files ?? [];
}

export async function downloadDrivePdf(
  accessToken: string,
  driveFileId: string,
): Promise<{ buffer: Buffer; metadata: DriveFileMeta }> {
  if (!/^[a-zA-Z0-9_-]+$/.test(driveFileId)) {
    throw new Error('Invalid Google Drive file identifier.');
  }

  const metaRes = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(driveFileId)}?fields=id,name,mimeType,size,webViewLink,createdTime,parents`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Failed to fetch Drive metadata (${metaRes.status}): ${errText}`);
  }
  const metadata = (await metaRes.json()) as DriveFileMeta;
  if (metadata.mimeType !== 'application/pdf') {
    throw new Error('Selected Drive file is not a PDF document.');
  }

  const mediaRes = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(driveFileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!mediaRes.ok) {
    const errText = await mediaRes.text();
    throw new Error(`Failed to download PDF from Drive (${mediaRes.status}): ${errText}`);
  }

  const arrayBuffer = await mediaRes.arrayBuffer();
  return { buffer: Buffer.from(arrayBuffer), metadata };
}

export async function verifyDriveConnection(accessToken: string): Promise<{
  connected: boolean;
  folderId?: string;
  folderName?: string;
  userEmail?: string;
  error?: string;
}> {
  try {
    const aboutRes = await fetch(`${DRIVE_API}/about?fields=user(emailAddress,displayName)`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!aboutRes.ok) {
      return {
        connected: false,
        error: `Google Drive access returned ${aboutRes.status}. Reconnect your Google account.`,
      };
    }
    const about = (await aboutRes.json()) as { user?: { emailAddress?: string } };
    const folder = await ensureDriveFolder(accessToken, process.env['GOOGLE_DRIVE_FOLDER_ID']);
    return {
      connected: true,
      folderId: folder.id,
      folderName: folder.name,
      userEmail: about.user?.emailAddress,
    };
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : 'Unable to verify Google Drive connection.',
    };
  }
}

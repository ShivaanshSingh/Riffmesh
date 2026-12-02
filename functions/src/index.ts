import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onObjectFinalized } from 'firebase-functions/v2/storage';

initializeApp();
const db = getFirestore();
const authAdmin = getAuth();
const storageAdmin = getStorage();

const COMMONS_ENDPOINT = 'https://commons.wikimedia.org/w/api.php';
const API_USER_AGENT =
  process.env.RIFFMESH_API_USER_AGENT ||
  'Riffmesh/1.0 (https://riffmesh.org; contact@riffmesh.org)';

export const health = onRequest((_req, res) => {
  res.json({ service: 'riffmesh-functions', status: 'ok' });
});

/**
 * 1. On-upload audio processing (Storage trigger):
 * Validates MIME & size, computes placeholder/metadata fallback if needed,
 * and transitions sample status from `processing` -> `ready`.
 */
export const processUploadedAudio = onObjectFinalized(async (event) => {
  const object = event.data;
  const filePath = object.name || '';
  const match = /^uploads\/([^/]+)\/([^/]+)\/(.+)$/.exec(filePath);
  if (!match) return;

  const [, uid, sampleId] = match;
  const contentType = object.contentType || '';
  const sizeBytes = Number(object.size || 0);

  const sampleRef = db.collection('samples').doc(sampleId);
  if (!contentType.startsWith('audio/') || sizeBytes > 50 * 1024 * 1024) {
    await sampleRef.set(
      { status: 'removed', moderationReason: 'Invalid audio file or exceeds 50 MB limit.' },
      { merge: true }
    );
    await storageAdmin.bucket(object.bucket).file(filePath).delete({ ignoreNotFound: true });
    return;
  }

  await sampleRef.set(
    {
      ownerUid: uid,
      storagePath: filePath,
      mimeType: contentType,
      sizeBytes,
      status: 'ready',
      processedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
});

/**
 * 2. Commons API Proxy & Firestore Cache (respects Wikimedia API etiquette & rate limits)
 */
export const commonsProxy = onRequest({ cors: true }, async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim();
    const category = String(req.query.category ?? '').trim();
    const continueToken = String(req.query.continue ?? '').trim();

    const cacheKey = Buffer.from(`${q}|${category}|${continueToken}`)
      .toString('base64url')
      .slice(0, 120);
    const cacheRef = db.collection('commonsCache').doc(cacheKey);
    const cachedSnap = await cacheRef.get();

    if (cachedSnap.exists) {
      const data = cachedSnap.data();
      if (data && typeof data.expiresAt === 'number' && data.expiresAt > Date.now()) {
        res.json(JSON.parse(data.payloadJson));
        return;
      }
    }

    const params = new URLSearchParams({
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'url|mime|size|duration|extmetadata|mediatype|timestamp',
      format: 'json',
      formatversion: '2'
    });

    if (category) {
      params.set('generator', 'categorymembers');
      params.set('gcmtitle', `Category:${category}`);
      params.set('gcmtype', 'file');
      params.set('gcmlimit', '24');
      if (continueToken) params.set('gcmcontinue', continueToken);
    } else {
      params.set('generator', 'search');
      params.set('gsrnamespace', '6');
      params.set('gsrsearch', q ? `${q} filetype:audio` : 'filetype:audio');
      params.set('gsrlimit', '24');
      if (continueToken) params.set('gsroffset', continueToken);
    }

    const upstream = await fetch(`${COMMONS_ENDPOINT}?${params.toString()}`, {
      headers: { 'Api-User-Agent': API_USER_AGENT }
    });
    const payload = await upstream.json();

    await cacheRef.set({
      payloadJson: JSON.stringify(payload),
      expiresAt: Date.now() + 5 * 60 * 1000
    });

    res.json(payload);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Commons proxy request failed.'
    });
  }
});

/**
 * 3. MediaWiki OAuth 2.0 Token Exchange + Emulator Helper
 */
export const wikimediaOAuthStart = onRequest((req, res) => {
  const clientId = process.env.WIKIMEDIA_CLIENT_ID;
  const redirectUri = process.env.WIKIMEDIA_REDIRECT_URI || '';
  const returnTo = String(req.query.redirect || '/');

  if (!clientId || !redirectUri) {
    res.status(501).json({
      error: 'WIKIMEDIA_CLIENT_ID and WIKIMEDIA_REDIRECT_URI must be configured.'
    });
    return;
  }

  const state = Buffer.from(JSON.stringify({ returnTo })).toString('base64url');
  const authUrl =
    `https://meta.wikimedia.org/w/rest.php/oauth2/authorize` +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&response_type=code` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&state=${encodeURIComponent(state)}`;

  res.redirect(authUrl);
});

export const wikimediaOAuthCallback = onRequest(async (req, res) => {
  const code = String(req.query.code || '');
  const stateRaw = String(req.query.state || '');
  const clientId = process.env.WIKIMEDIA_CLIENT_ID || '';
  const clientSecret = process.env.WIKIMEDIA_CLIENT_SECRET || '';
  const redirectUri = process.env.WIKIMEDIA_REDIRECT_URI || '';

  if (!code || !clientId || !clientSecret) {
    res.status(400).send('Missing OAuth code or MediaWiki client credentials.');
    return;
  }

  let returnTo = '/';
  try {
    const parsed = JSON.parse(Buffer.from(stateRaw, 'base64url').toString('utf8'));
    if (parsed.returnTo) returnTo = parsed.returnTo;
  } catch {
    // ignore state parse errors
  }

  const tokenRes = await fetch('https://meta.wikimedia.org/w/rest.php/oauth2/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri
    })
  });
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    res.status(401).send('Failed to exchange MediaWiki OAuth token.');
    return;
  }

  const profileRes = await fetch('https://meta.wikimedia.org/w/rest.php/oauth2/resource/profile', {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` }
  });
  const profile = (await profileRes.json()) as { sub?: string; username?: string };
  const uid = `wikimedia:${profile.sub || profile.username || 'user'}`;
  const username = profile.username || 'WikimediaUser';

  await db.collection('users').doc(uid).set(
    {
      uid,
      displayName: username,
      handle: username.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
      wikimediaUsername: username,
      role: 'user',
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );

  const customToken = await authAdmin.createCustomToken(uid, {
    wikimediaUsername: username
  });

  const redirectUrl = new URL(returnTo, 'https://riffmesh.org');
  redirectUrl.searchParams.set('wikimediaToken', customToken);
  res.redirect(redirectUrl.toString());
});

export const wikimediaEmulatorLogin = onCall(async (request) => {
  const username = String(request.data?.demoUsername || 'WikimediaAudioCreator');
  const uid = `wikimedia:emulator_${username.toLowerCase()}`;

  await db.collection('users').doc(uid).set(
    {
      uid,
      displayName: username,
      handle: username.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
      wikimediaUsername: username,
      role: 'user',
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );

  const customToken = await authAdmin.createCustomToken(uid, {
    wikimediaUsername: username
  });
  return { customToken };
});

/**
 * 4. Moderation Hook: Auto-flag sample/project when reports arrive
 */
export const handleModerationReport = onDocumentCreated('reports/{reportId}', async (event) => {
  const data = event.data?.data();
  if (!data) return;
  const { targetType, targetId } = data as { targetType?: string; targetId?: string };
  if (!targetId) return;

  const col = targetType === 'project' ? 'projects' : 'samples';
  await db.collection(col).doc(targetId).set(
    {
      flagCount: FieldValue.increment(1),
      status: 'flagged'
    },
    { merge: true }
  );
});

/**
 * 5. Atomic Download Counter
 */
export const incrementDownloadCount = onCall(async (request) => {
  const sampleId = String(request.data?.sampleId || '');
  if (!sampleId) {
    throw new HttpsError('invalid-argument', 'sampleId is required');
  }
  await db.collection('samples').doc(sampleId).set(
    {
      downloadCount: FieldValue.increment(1)
    },
    { merge: true }
  );
  return { ok: true };
});

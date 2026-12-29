const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Persistent stateless session tokens (survives Vercel serverless cold starts)
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SESSION_SECRET = process.env.SESSION_SECRET
  || (process.env.SUPABASE_SERVICE_ROLE_KEY
    ? crypto.createHash('sha256').update(`${process.env.SUPABASE_SERVICE_ROLE_KEY}:bunnieschi-session-v1`).digest('hex')
    : crypto.randomBytes(32).toString('hex'));

// Optional in-memory cache (fast path on warm instances)
const activeSessions = new Map();

function base64UrlEncode(str) {
  return Buffer.from(str, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 ? '='.repeat(4 - (normalized.length % 4)) : '';
  return Buffer.from(normalized + pad, 'base64').toString('utf8');
}

function createSessionToken(shopInfo) {
  const payload = {
    shopId: shopInfo.shopId || shopInfo.id,
    email: shopInfo.email,
    shopName: shopInfo.shopName,
    exp: Date.now() + SESSION_TTL_MS
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const token = `bunnies.${encoded}.${sig}`;

  activeSessions.set(token, {
    shopId: payload.shopId,
    email: payload.email,
    shopName: payload.shopName,
    avatar: shopInfo.avatar || ''
  });

  return token;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;

  const cached = activeSessions.get(token);
  if (cached) return cached;

  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'bunnies') return null;

  const encoded = parts[1];
  const incomingSig = parts[2];
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

  const a = Buffer.from(incomingSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(encoded));
    if (!payload || !payload.shopId || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    const session = {
      shopId: payload.shopId,
      email: payload.email || '',
      shopName: payload.shopName || '',
      avatar: ''
    };
    activeSessions.set(token, session);
    return session;
  } catch (e) {
    return null;
  }
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

// Seed default shop on startup if empty
async function initDefaultShop() {
  try {
    const existing = await db.getShopByEmail('admin@bunnieschi.com');
    if (!existing) {
      await db.createShop({
        shopName: 'Bunnieschi Shop',
        email: 'admin@bunnieschi.com',
        password: 'bunnies123'
      });
      console.log('[Auth] Default shop initialized (admin@bunnieschi.com / bunnies123)');
    }
  } catch (err) {
    console.warn('[Auth] Default shop init check:', err.message);
  }
}
initDefaultShop();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname));

// Direct Web Page Routes & Static Assets
app.get('/style.css', (req, res) => {
  res.type('text/css');
  const p1 = path.join(__dirname, 'style.css');
  const p2 = path.join(__dirname, 'public', 'style.css');
  if (fs.existsSync(p1)) return res.sendFile(p1);
  if (fs.existsSync(p2)) return res.sendFile(p2);
  res.status(404).send('/* style.css not found */');
});

app.get('/register.js', (req, res) => {
  res.type('application/javascript');
  const p1 = path.join(__dirname, 'register.js');
  const p2 = path.join(__dirname, 'public', 'register.js');
  if (fs.existsSync(p1)) return res.sendFile(p1);
  if (fs.existsSync(p2)) return res.sendFile(p2);
  res.status(404).send('// register.js not found');
});

app.get('/app.js', (req, res) => {
  res.type('application/javascript');
  const p1 = path.join(__dirname, 'app.js');
  const p2 = path.join(__dirname, 'public', 'app.js');
  if (fs.existsSync(p1)) return res.sendFile(p1);
  if (fs.existsSync(p2)) return res.sendFile(p2);
  res.status(404).send('// app.js not found');
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, 'register.html'));
});
app.get('/register.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'register.html'));
});
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// URL normalization for Vercel Serverless Function & Edge Rewrites
app.use((req, res, next) => {
  if (!req.url.startsWith('/api') && (
    req.url.startsWith('/auth') ||
    req.url.startsWith('/accounts') ||
    req.url.startsWith('/fetch-') ||
    req.url.startsWith('/settings') ||
    req.url.startsWith('/app-presets') ||
    req.url.startsWith('/me')
  )) {
    req.url = '/api' + req.url;
  }
  next();
});

// Authentication Middleware
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' });
  }

  const token = authHeader.split(' ')[1];
  const session = verifySessionToken(token);
  if (!session) {
    return res.status(401).json({ success: false, error: 'Session หมดอายุ กรุณาเข้าสู่ระบบใหม่' });
  }

  req.user = session;
  next();
}

// Health Check & Database Diagnostic Endpoint
app.get(['/api/health', '/health', '/api/db-check'], async (req, res) => {
  const supabaseLive = await db.checkSupabaseLive();
  res.json({
    ok: true,
    status: 'running',
    service: 'Bunnieschi Mail Hub',
    db: db.getDbStatus(),
    supabaseLive,
    time: new Date().toISOString()
  });
});

// Database Sync / Migrate Endpoint (Local JSON -> Supabase)
app.all(['/api/db-sync', '/api/admin/sync-supabase'], async (req, res) => {
  try {
    const result = await db.syncLocalToSupabase();
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ====================================================================
// 1. AUTHENTICATION & SHOP REGISTRATION ENDPOINTS
// ====================================================================

// Shop Registration (สำหรับสมัครสมาชิกร้านค้าใหม่)
app.post(['/api/auth/register', '/auth/register'], async (req, res) => {
  const { shopName, email, password, avatar } = req.body;

  if (!shopName || !shopName.trim()) {
    return res.status(400).json({ success: false, error: 'กรุณาระบุชื่อร้านค้า' });
  }
  if (!email || !email.trim()) {
    return res.status(400).json({ success: false, error: 'กรุณาระบุอีเมลของร้านค้า' });
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ success: false, error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanShopName = shopName.trim();

  try {
    const existing = await db.getShopByEmail(cleanEmail);
    if (existing) {
      return res.status(400).json({ success: false, error: 'อีเมลนี้มีร้านค้าลงทะเบียนไว้แล้ว' });
    }

    const newShop = await db.registerShopUser({
      shopName: cleanShopName,
      email: cleanEmail,
      password: password.trim(),
      avatar: avatar || ''
    });

    // Auto login (30-day signed session token)
    const token = createSessionToken({
      shopId: newShop.id,
      email: newShop.email,
      shopName: newShop.shopName,
      avatar: newShop.avatar || ''
    });

    return res.json({
      success: true,
      message: `สมัครสมาชิกร้านค้า ${cleanShopName} สำเร็จ (บันทึกใน Supabase Auth เรียบร้อย)`,
      token,
      shop: {
        id: newShop.id,
        shopName: newShop.shopName,
        email: newShop.email,
        avatar: newShop.avatar || ''
      }
    });

  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ success: false, error: err.message || 'การสมัครสมาชิกล้มเหลว' });
  }
});

// Login (รองรับทั้ง Supabase Auth และ Database)
app.post(['/api/auth/login', '/auth/login'], async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, error: 'กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่าน' });
  }

  let searchEmail = username.trim().toLowerCase();
  // Support legacy username 'admin'
  if (searchEmail === 'admin') {
    searchEmail = 'admin@bunnieschi.com';
  }

  try {
    // 1. Try authenticating with Supabase Auth first
    if (db.isSupabaseConfigured()) {
      const authClient = db.getSupabaseClient();
      if (authClient) {
        try {
          const { data: authData, error: authErr } = await authClient.auth.signInWithPassword({
            email: searchEmail,
            password: password.trim()
          });

          if (!authErr && authData && authData.user) {
            const user = authData.user;
            const meta = user.user_metadata || {};
            const shopRecord = await db.getShopById(user.id);

            const shopInfo = {
              id: user.id,
              shopName: (shopRecord && shopRecord.shopName) || meta.shop_name || searchEmail.split('@')[0],
              email: user.email,
              avatar: (shopRecord && shopRecord.avatar) || meta.avatar || ''
            };

            const token = createSessionToken({
              shopId: shopInfo.id,
              email: shopInfo.email,
              shopName: shopInfo.shopName,
              avatar: shopInfo.avatar
            });

            return res.json({
              success: true,
              message: 'เข้าสู่ระบบสำเร็จ (Supabase Auth)',
              token,
              shop: shopInfo
            });
          }
        } catch (supabaseAuthErr) {
          console.warn('[Login] Supabase Auth signIn attempt failed, falling back to db lookup:', supabaseAuthErr.message);
        }
      }
    }

    // 2. Fallback to shops table lookup
    const shop = await db.getShopByEmail(searchEmail);
    if (!shop) {
      return res.status(401).json({ success: false, error: 'ไม่พบร้านค้าที่ใช้อีเมลนี้ในระบบ' });
    }

    const incomingHash = hashPassword(password.trim());
    if (shop.passwordHash !== incomingHash) {
      return res.status(401).json({ success: false, error: 'รหัสผ่านไม่ถูกต้อง' });
    }

    const token = createSessionToken({
      shopId: shop.id,
      email: shop.email,
      shopName: shop.shopName,
      avatar: shop.avatar || ''
    });

    return res.json({
      success: true,
      message: 'เข้าสู่ระบบสำเร็จ',
      token,
      shop: {
        id: shop.id,
        shopName: shop.shopName,
        email: shop.email,
        avatar: shop.avatar || ''
      }
    });

  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, error: err.message || 'การเข้าสู่ระบบล้มเหลว' });
  }
});

// Check Session
app.get(['/api/auth/check', '/auth/check'], async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.json({ authenticated: false });
  }
  const token = authHeader.split(' ')[1];
  const session = verifySessionToken(token);
  if (!session) {
    return res.json({ authenticated: false });
  }

  try {
    const freshShop = await db.getShopById(session.shopId);
    if (freshShop) {
      session.shopName = freshShop.shopName || session.shopName;
      session.email = freshShop.email || session.email;
      session.avatar = freshShop.avatar || session.avatar || '';
      session.subtitle = freshShop.subtitle !== undefined ? freshShop.subtitle : '';
      session.badge = freshShop.badge !== undefined ? freshShop.badge : 'メール管理';
      session.notice = freshShop.notice !== undefined ? freshShop.notice : '';
      session.banner = freshShop.banner || '';
      session.bannerPreset = freshShop.bannerPreset || 'bakery';
    }
  } catch (e) {}

  return res.json({ authenticated: true, shop: session });
});

// Logout
app.post(['/api/auth/logout', '/auth/logout'], (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    activeSessions.delete(token);
  }
  res.json({ success: true, message: 'ออกจากระบบเรียบร้อย' });
});

// Update Shop Profile (Avatar, Banner, Name, Subtitle, Badge, Notice)
app.post(['/api/shop/profile', '/shop/profile'], requireAuth, async (req, res) => {
  const shopId = req.user.shopId;
  const { avatar, shopName, subtitle, badge, notice, banner, bannerPreset } = req.body;

  try {
    const updated = await db.updateShopProfile(shopId, {
      avatar,
      shopName,
      subtitle,
      badge,
      notice,
      banner,
      bannerPreset
    });

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const session = activeSessions.get(token);
      if (session) {
        if (avatar !== undefined) session.avatar = avatar;
        if (shopName !== undefined && String(shopName).trim()) session.shopName = String(shopName).trim();
        if (subtitle !== undefined) session.subtitle = String(subtitle).trim();
        if (badge !== undefined) session.badge = String(badge).trim();
        if (notice !== undefined) session.notice = String(notice).trim();
        if (banner !== undefined) session.banner = banner;
        if (bannerPreset !== undefined) session.bannerPreset = bannerPreset;
      }
    }

    res.json({
      success: true,
      message: updated.needsBannerSql
        ? 'บันทึกชื่อและข้อความแล้ว (แต่รูปพื้นหลังต้องรัน SQL เพิ่มคอลัมน์ใน Supabase ก่อนครับ)'
        : 'อัปเดตการตั้งค่าร้านค้าเรียบร้อยแล้ว',
      needsBannerSql: Boolean(updated.needsBannerSql),
      shop: updated
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ====================================================================
// 2. CENTRAL GMAIL (IMAP) SETTINGS & APP PRESETS (Scoped by shopId)
// ====================================================================

app.get('/api/settings', requireAuth, async (req, res) => {
  try {
    const settings = await db.getSettings(req.user.shopId);
    res.json({
      success: true,
      settings: {
        domain: settings.domain || 'outlook.com',
        imapHost: settings.imapHost || 'imap.gmail.com',
        imapPort: settings.imapPort || 993,
        imapSecure: settings.imapSecure !== undefined ? Boolean(settings.imapSecure) : true,
        rejectUnauthorized: Boolean(settings.rejectUnauthorized),
        useCatchAll: settings.useCatchAll !== undefined ? Boolean(settings.useCatchAll) : true,
        catchAllEmail: settings.catchAllEmail || '',
        catchAllPassword: '',
        hasCatchAllPassword: Boolean(settings.catchAllPassword)
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/settings', requireAuth, async (req, res) => {
  const current = await db.getSettings(req.user.shopId);
  const {
    domain,
    imapHost,
    imapPort,
    imapSecure,
    rejectUnauthorized,
    useCatchAll,
    catchAllEmail,
    catchAllPassword
  } = req.body;

  const cleanEmail = (catchAllEmail !== undefined ? catchAllEmail : current.catchAllEmail || '').trim();
  const cleanHost = (imapHost || current.imapHost || 'imap.gmail.com').trim();
  let cleanPass = current.catchAllPassword || '';
  if (typeof catchAllPassword === 'string' && catchAllPassword.trim() !== '') {
    cleanPass = cleanHost.toLowerCase().includes('gmail')
      ? catchAllPassword.replace(/\s+/g, '')
      : catchAllPassword.trim();
  }

  const updated = {
    domain: (domain || current.domain || 'outlook.com').trim(),
    imapHost: cleanHost,
    imapPort: parseInt(imapPort, 10) || 993,
    imapSecure: imapSecure !== undefined ? Boolean(imapSecure) : true,
    rejectUnauthorized: Boolean(rejectUnauthorized),
    useCatchAll: useCatchAll !== undefined ? Boolean(useCatchAll) : true,
    catchAllEmail: cleanEmail,
    catchAllPassword: cleanPass
  };

  try {
    await db.saveSettings(req.user.shopId, updated);
    res.json({
      success: true,
      message: 'บันทึกการตั้งค่า Gmail กลางเรียบร้อย',
      settings: {
        ...updated,
        catchAllPassword: '',
        hasCatchAllPassword: Boolean(updated.catchAllPassword)
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Test Central Gmail IMAP Connection
app.post('/api/settings/test-imap', requireAuth, async (req, res) => {
  const current = await db.getSettings(req.user.shopId);
  const { imapHost, imapPort, catchAllEmail, catchAllPassword } = req.body || {};

  const host = (imapHost || current.imapHost || 'imap.gmail.com').trim();
  const port = parseInt(imapPort || current.imapPort, 10) || 993;
  const authUser = (catchAllEmail !== undefined && catchAllEmail.trim() !== '' ? catchAllEmail : current.catchAllEmail || '').trim();
  let authPass = (typeof catchAllPassword === 'string' && catchAllPassword.trim() !== '')
    ? catchAllPassword.trim()
    : (current.catchAllPassword || '').trim();

  if (host.toLowerCase().includes('gmail')) {
    authPass = authPass.replace(/\s+/g, '');
  }

  if (!authUser || !authPass) {
    return res.status(400).json({
      success: false,
      error: 'กรุณากรอกอีเมล Gmail กลางและ App Password 16 หลักให้ครบก่อนทดสอบ'
    });
  }

  const client = new ImapFlow({
    host,
    port,
    secure: true,
    auth: { user: authUser, pass: authPass },
    tls: { rejectUnauthorized: false },
    logger: false,
    connectionTimeout: 12000,
    greetingTimeout: 12000
  });

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    let totalMessages = 0;
    try {
      totalMessages = client.mailbox.exists || 0;
    } finally {
      lock.release();
    }
    return res.json({
      success: true,
      totalMessages,
      message: `เชื่อมต่อ ${authUser} สำเร็จ! พบจดหมายใน INBOX ทั้งหมด ${totalMessages} ฉบับ`
    });
  } catch (err) {
    let msg = err.message || 'ไม่สามารถเชื่อมต่อ IMAP ได้';
    if (err.authenticationFailed || /invalid credentials|auth|login|password/i.test(msg)) {
      msg = 'เข้าสู่ระบบไม่สำเร็จ: หากใช้ Gmail กรุณาใช้ App Password 16 หลัก (ไม่ใช่รหัสผ่าน Gmail ปกติ) และเปิดยืนยันตัวตน 2 ขั้นตอนแล้ว';
    } else if (/ENOTFOUND|ETIMEDOUT|ECONNREFUSED/i.test(msg)) {
      msg = `ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ ${host}:${port}`;
    }
    return res.status(400).json({ success: false, error: msg });
  } finally {
    try { await client.logout(); } catch (e) {}
  }
});

// Get App Presets
app.get('/api/app-presets', requireAuth, async (req, res) => {
  try {
    const apps = await db.getAppPresets(req.user.shopId);
    res.json({ success: true, apps });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Add App Preset
app.post('/api/app-presets', requireAuth, async (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, error: 'กรุณาระบุชื่อแอปพลิเคชัน' });
  }

  try {
    const apps = await db.addAppPreset(req.user.shopId, name.trim());
    res.json({ success: true, message: `เพิ่มแอป ${name.trim()} เรียบร้อย`, apps });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ====================================================================
// 3. ACCOUNTS MANAGEMENT (Scoped by shopId)
// ====================================================================

app.get('/api/accounts', requireAuth, async (req, res) => {
  const { q, app: appFilter, duration, status } = req.query;
  try {
    const accounts = await db.getAccounts(req.user.shopId, { q, app: appFilter, duration, status });
    res.json({ success: true, accounts, count: accounts.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create Account (Supports full Outlook / Hotmail / any email address)
app.post('/api/accounts', requireAuth, async (req, res) => {
  const shopId = req.user.shopId;
  const settings = await db.getSettings(shopId);
  const {
    email,
    emailPrefix,
    password,
    apps = [],
    duration = '30_days',
    durationCustom = '',
    note,
    status = 'active'
  } = req.body;

  const rawEmailInput = (email || emailPrefix || '').trim().toLowerCase();
  if (!rawEmailInput) {
    return res.status(400).json({ success: false, error: 'กรุณาระบุอีเมลบัญชี (เช่น user@outlook.com หรือ user@hotmail.com)' });
  }
  if (!password || !password.trim()) {
    return res.status(400).json({ success: false, error: 'กรุณาระบุรหัสผ่านของบัญชี' });
  }

  let fullEmail = rawEmailInput;
  if (!fullEmail.includes('@')) {
    const defaultDomain = (settings.domain && settings.domain !== 'bunnieschi.com') ? settings.domain : 'outlook.com';
    fullEmail = `${fullEmail}@${defaultDomain}`;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(fullEmail)) {
    return res.status(400).json({ success: false, error: 'รูปแบบอีเมลไม่ถูกต้อง (ตัวอย่าง: name@outlook.com)' });
  }

  const cleanPrefix = fullEmail.split('@')[0];

  // Check duplicate inside this shop's accounts
  const existingAccounts = await db.getAccounts(shopId);
  if (existingAccounts.some(acc => (acc.email || '').toLowerCase() === fullEmail.toLowerCase())) {
    return res.status(400).json({ success: false, error: `อีเมล ${fullEmail} มีอยู่ในระบบร้านของคุณแล้ว` });
  }

  let selectedApps = [];
  if (Array.isArray(apps) && apps.length > 0) {
    selectedApps = apps.map(a => a.trim()).filter(Boolean);
  } else {
    selectedApps = ['Other'];
  }

  const newAccount = {
    id: 'acc_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 5),
    shopId,
    email: fullEmail,
    emailPrefix: cleanPrefix,
    password: password.trim(),
    apps: selectedApps,
    duration: duration || '30_days',
    durationCustom: durationCustom ? durationCustom.trim() : '',
    note: note ? note.trim() : '',
    status: status || 'active',
    createdAt: new Date().toISOString(),
    lastOtp: null
  };

  try {
    await db.createAccount(shopId, newAccount);
    res.json({ success: true, message: `เพิ่มบัญชี ${fullEmail} สำเร็จ`, account: newAccount });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update Account
app.put('/api/accounts/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  const shopId = req.user.shopId;
  const { password, apps, duration, durationCustom, note, status } = req.body;

  try {
    const updated = await db.updateAccount(shopId, id, {
      password,
      apps,
      duration,
      durationCustom,
      note,
      status
    });
    if (!updated) {
      return res.status(404).json({ success: false, error: 'ไม่พบบัญชีนี้ในระบบร้านของคุณ' });
    }
    res.json({ success: true, message: 'อัปเดตข้อมูลบัญชีสำเร็จ', account: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete Account
app.delete('/api/accounts/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  const shopId = req.user.shopId;

  try {
    const deleted = await db.deleteAccount(shopId, id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'ไม่พบบัญชีนี้ในระบบร้านของคุณ' });
    }
    res.json({ success: true, message: 'ลบบัญชีเรียบร้อย' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ====================================================================
// 3.5 CLOUDFLARE INBOUND EMAIL WEBHOOK (Instant zero-credential OTP)
// ====================================================================

app.post(['/api/webhook/email', '/webhook/email'], async (req, res) => {
  try {
    const { to, from, raw, subject, text, html } = req.body || {};
    console.log('[Webhook Inbound Email]', { to, from, subject });

    let emailSubject = subject || '';
    let emailFrom = from || '';
    let emailTo = to || '';
    let emailText = text || '';
    let emailHtml = html || '';

    if (raw) {
      try {
        const parsed = await simpleParser(raw);
        emailSubject = parsed.subject || emailSubject;
        emailFrom = (parsed.from && (parsed.from.text || parsed.from.value?.[0]?.address)) || emailFrom;
        if (!emailTo && parsed.to) {
          emailTo = parsed.to.text || (parsed.to.value && parsed.to.value[0]?.address) || '';
        }
        emailText = parsed.text || emailText;
        emailHtml = parsed.html || emailHtml;
      } catch (pErr) {
        console.warn('[Webhook] simpleParser notice:', pErr.message);
      }
    }

    const { primaryOtp, allCandidates } = extractOtp(emailSubject, emailText);
    const otpCode = primaryOtp || (allCandidates && allCandidates[0]) || '';
    const emailLinks = extractLinks(emailText, emailHtml);

    // Look up account matching recipient address
    let account = await db.findAccountByEmail(emailTo);

    if (!account) {
      try {
        const defaultShop = (await db.getShopByEmail('admin@bunnieschi.com')) || { id: 'default-shop' };
        account = await db.createAccount(defaultShop.id, {
          email: emailTo,
          emailPrefix: emailTo.split('@')[0],
          apps: ['Netflix'],
          duration: '30_days',
          note: 'Auto-created from inbound email'
        });
      } catch (cErr) {
        console.warn('[Webhook] Auto-create account notice:', cErr.message);
      }
    }

    if (account) {
      await db.updateAccount(account.shopId, account.id, {
        lastOtp: {
          code: otpCode,
          allOtps: allCandidates,
          links: emailLinks,
          subject: emailSubject || '(ไม่มีหัวข้อ)',
          from: emailFrom || 'Cloudflare Inbound',
          to: emailTo,
          date: new Date().toISOString(),
          bodyText: emailText.slice(0, 3000),
          bodyHtml: emailHtml || `<pre style="white-space: pre-wrap;">${escapeHtml(emailText)}</pre>`
        }
      });
      console.log(`[Webhook] Stored email for ${account.email}: OTP="${otpCode}", Links=${emailLinks.length}`);
      return res.json({ success: true, matchedAccount: account.email, otp: otpCode, links: emailLinks });
    } else {
      console.log(`[Webhook] No registered account matched email: ${emailTo}`);
      return res.json({ success: true, warning: 'Account not found in registered list', to: emailTo, otp: otpCode, links: emailLinks });
    }
  } catch (err) {
    console.error('[Webhook] Process error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ====================================================================
// 4. TARGETED ACCOUNT OTP & LINK FETCH (Via Central Gmail IMAP)
// ====================================================================

function buildCachedOtpResponse(account) {
  return {
    success: true,
    hasEmail: true,
    fromCache: true,
    accountEmail: account.email,
    accountApps: account.apps || [account.app || 'Other'],
    accountDuration: account.duration || '30_days',
    data: {
      subject: account.lastOtp.subject || '(อีเมลล่าสุดที่บันทึกไว้)',
      from: account.lastOtp.from || 'Cached Email',
      to: account.email,
      date: account.lastOtp.date || new Date(),
      otp: account.lastOtp.code || '',
      allOtps: account.lastOtp.allOtps || (account.lastOtp.code ? [account.lastOtp.code] : []),
      links: account.lastOtp.links || [],
      snippet: account.lastOtp.bodyText ? account.lastOtp.bodyText.slice(0, 300) : (account.lastOtp.code ? `OTP: ${account.lastOtp.code}` : ''),
      bodyText: account.lastOtp.bodyText || '',
      bodyHtml: account.lastOtp.bodyHtml || (account.lastOtp.code ? `<div>OTP: <strong>${escapeHtml(account.lastOtp.code)}</strong></div>` : '')
    }
  };
}

function getHeaderText(headers, name) {
  if (!headers || !headers.get) return '';
  const val = headers.get(name);
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) return val.map(v => (typeof v === 'string' ? v : (v.text || JSON.stringify(v)))).join(' ');
  if (typeof val === 'object') return val.text || JSON.stringify(val);
  return String(val);
}

function scoreMessageMatch(parsed, targetEmail, targetPrefix) {
  const toField = (parsed.to ? (parsed.to.text || '') : '').toLowerCase();
  const ccField = (parsed.cc ? (parsed.cc.text || '') : '').toLowerCase();
  const fromField = (parsed.from ? (parsed.from.text || '') : '').toLowerCase();
  const replyToField = (parsed.replyTo ? (parsed.replyTo.text || '') : '').toLowerCase();
  const subjectField = (parsed.subject || '').toLowerCase();

  const headerParts = [
    toField,
    ccField,
    fromField,
    replyToField,
    getHeaderText(parsed.headers, 'delivered-to'),
    getHeaderText(parsed.headers, 'x-original-to'),
    getHeaderText(parsed.headers, 'x-forwarded-to'),
    getHeaderText(parsed.headers, 'x-forwarded-for'),
    getHeaderText(parsed.headers, 'resent-to'),
    getHeaderText(parsed.headers, 'x-envelope-to')
  ].join(' ').toLowerCase();

  const bodyStr = ((parsed.text || '') + ' ' + (parsed.html || '')).toLowerCase();

  if (targetEmail && headerParts.includes(targetEmail)) return 3;
  if (targetEmail && (subjectField.includes(targetEmail) || bodyStr.includes(targetEmail))) return 2;

  // Fallback to prefix match only when prefix is distinctive (length >= 4)
  if (targetPrefix && targetPrefix.length >= 4) {
    if (headerParts.includes(targetPrefix) || bodyStr.includes(targetPrefix)) return 1;
  }
  return 0;
}

const MATCH_HEADER_FIELDS = [
  'to', 'cc', 'from', 'reply-to', 'subject',
  'delivered-to', 'x-original-to', 'x-forwarded-to',
  'x-forwarded-for', 'resent-to', 'x-envelope-to'
];

// Fast warm cache for account inbox (reduces repeated Gmail IMAP calls)
const inboxMemoryCache = new Map();
const INBOX_CACHE_TTL_MS = 45 * 1000;

function formatEnvelopeAddresses(list) {
  if (!Array.isArray(list)) return '';
  return list.map(a => `${a.name || ''} ${a.address || ''}`).join(' ');
}

function scoreHeaderCandidate(msg, targetEmail, targetPrefix) {
  const env = msg.envelope || {};
  const rawHeaders = msg.headers ? msg.headers.toString('utf8') : '';
  const combined = [
    rawHeaders,
    formatEnvelopeAddresses(env.to),
    formatEnvelopeAddresses(env.cc),
    formatEnvelopeAddresses(env.from),
    formatEnvelopeAddresses(env.replyTo),
    env.subject || ''
  ].join(' ').toLowerCase();

  if (targetEmail && combined.includes(targetEmail)) return 3;
  if (targetPrefix && targetPrefix.length >= 4 && combined.includes(targetPrefix)) return 1;
  return 0;
}

async function fetchParsedEmailsBySeqs(client, mailboxName, candidates) {
  if (!candidates || candidates.length === 0) return [];
  const seqSet = candidates.map(c => c.seq).join(',');
  const scoreBySeq = new Map(candidates.map(c => [c.seq, c.score]));
  const matches = [];

  for await (const msg of client.fetch(seqSet, { source: true, internalDate: true })) {
    if (!msg || !msg.source) continue;
    try {
      const parsed = await simpleParser(msg.source);
      const score = Math.max(scoreBySeq.get(msg.seq) || 0, 1);
      const subject = parsed.subject || '(ไม่มีหัวข้อ)';
      const from = parsed.from ? (parsed.from.text || parsed.from.value?.[0]?.address || '') : '';
      const to = parsed.to ? (parsed.to.text || '') : '';
      const date = parsed.date || msg.internalDate || new Date();
      const bodyText = parsed.text || '';
      const bodyHtml = parsed.html || '';
      const { primaryOtp, allCandidates } = extractOtp(subject, bodyText);
      const emailLinks = extractLinks(bodyText, bodyHtml);

      matches.push({
        id: `${mailboxName}:${msg.seq}:${new Date(date).getTime()}`,
        seq: msg.seq,
        folder: mailboxName,
        matchScore: score,
        subject,
        from,
        to,
        date: new Date(date).toISOString(),
        otp: primaryOtp || '',
        allOtps: allCandidates,
        links: emailLinks,
        snippet: bodyText.replace(/\s+/g, ' ').trim().slice(0, 140),
        bodyText: bodyText.slice(0, 15000),
        bodyHtml: bodyHtml || `<pre style="white-space: pre-wrap; font-family: sans-serif;">${escapeHtml(bodyText)}</pre>`
      });
    } catch (itemErr) {
      // Ignore individual corrupt message
    }
  }
  return matches;
}

async function findLatestEmailInMailbox(client, mailboxName, targetEmail, targetPrefix) {
  let lock;
  try {
    lock = await client.getMailboxLock(mailboxName);
  } catch (e) {
    return null;
  }

  try {
    const totalMessages = client.mailbox.exists || 0;
    if (totalMessages === 0) return null;

    // Pass 1: Single batched lightweight header fetch (10x faster than full source loop)
    const checkCount = Math.min(40, totalMessages);
    const startSeq = totalMessages - checkCount + 1;
    const candidates = [];

    for await (const msg of client.fetch(`${startSeq}:${totalMessages}`, {
      envelope: true,
      headers: MATCH_HEADER_FIELDS,
      internalDate: true
    })) {
      const score = scoreHeaderCandidate(msg, targetEmail, targetPrefix);
      if (score >= 1) {
        candidates.push({ seq: msg.seq, score, date: msg.internalDate });
      }
    }

    // Prefer strongest (full email) match, newest first
    let picked = null;
    const strong = candidates.filter(c => c.score >= 3).sort((a, b) => b.seq - a.seq);
    const weak = candidates.filter(c => c.score < 3).sort((a, b) => b.seq - a.seq);
    if (strong.length > 0) picked = strong[0];
    else if (weak.length > 0) picked = weak[0];

    if (picked) {
      const fullMsg = await client.fetchOne(picked.seq, { source: true, internalDate: true });
      if (fullMsg && fullMsg.source) {
        const parsed = await simpleParser(fullMsg.source);
        return { seq: picked.seq, mailbox: mailboxName, parsed, internalDate: fullMsg.internalDate };
      }
    }

    // Pass 2 fallback (only INBOX): check 8 newest bodies if headers didn't match
    if (mailboxName === 'INBOX') {
      const bodyStart = Math.max(1, totalMessages - 7);
      for (let seq = totalMessages; seq >= bodyStart; seq--) {
        try {
          const msg = await client.fetchOne(seq, { source: true, internalDate: true });
          if (!msg || !msg.source) continue;
          const parsed = await simpleParser(msg.source);
          if (scoreMessageMatch(parsed, targetEmail, targetPrefix) >= 2) {
            return { seq, mailbox: mailboxName, parsed, internalDate: msg.internalDate };
          }
        } catch (e) {}
      }
    }

    return null;
  } finally {
    lock.release();
  }
}

app.post('/api/accounts/:id/fetch-otp', requireAuth, async (req, res) => {
  const { id } = req.params;
  const shopId = req.user.shopId;

  const account = await db.getAccountById(shopId, id);
  if (!account) {
    return res.status(404).json({ success: false, error: 'ไม่พบบัญชีที่ระบุในร้านของคุณ' });
  }

  const settings = await db.getSettings(shopId);
  const host = (settings.imapHost || 'imap.gmail.com').trim();
  const port = parseInt(settings.imapPort, 10) || 993;
  const authUser = (settings.catchAllEmail || '').trim();
  let authPass = (settings.catchAllPassword || '').trim();
  if (host.toLowerCase().includes('gmail')) {
    authPass = authPass.replace(/\s+/g, '');
  }

  // If shop has not configured their central Gmail yet
  if (!authUser || !authPass) {
    if (account.lastOtp && (account.lastOtp.code || (account.lastOtp.links && account.lastOtp.links.length > 0) || account.lastOtp.subject)) {
      return res.json(buildCachedOtpResponse(account));
    }
    return res.json({
      success: true,
      hasEmail: false,
      needsSetup: true,
      accountEmail: account.email,
      message: 'ยังไม่ได้ตั้งค่า Gmail กลางของร้าน — กรุณากดปุ่ม "Gmail กลาง" ด้านบน แล้วกรอกอีเมล Gmail กับ App Password 16 หลัก'
    });
  }

  const client = new ImapFlow({
    host,
    port,
    secure: true,
    auth: { user: authUser, pass: authPass },
    tls: { rejectUnauthorized: false },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000
  });

  try {
    await client.connect();

    const targetEmail = (account.email || '').toLowerCase();
    const targetPrefix = (account.emailPrefix || targetEmail.split('@')[0] || '').toLowerCase();

    // 1. Check INBOX first
    let matched = await findLatestEmailInMailbox(client, 'INBOX', targetEmail, targetPrefix);

    // 2. If not found in INBOX, also check Gmail Spam / Junk folder
    if (!matched) {
      const spamCandidates = ['[Gmail]/Spam', 'Junk', 'Spam', '[Gmail]/จดหมายขยะ'];
      for (const folder of spamCandidates) {
        matched = await findLatestEmailInMailbox(client, folder, targetEmail, targetPrefix);
        if (matched) break;
      }
    }

    if (!matched) {
      if (account.lastOtp && (account.lastOtp.code || (account.lastOtp.links && account.lastOtp.links.length > 0))) {
        return res.json(buildCachedOtpResponse(account));
      }
      return res.json({
        success: true,
        hasEmail: false,
        accountEmail: account.email,
        message: `เชื่อมต่อ Gmail (${authUser}) สำเร็จแล้ว แต่ยังไม่พบจดหมายของ ${account.email} ใน INBOX หรือ Spam (ตรวจสอบว่าตั้ง Forward ใน Outlook/Hotmail เรียบร้อยแล้ว)`
      });
    }

    const { parsed, seq, mailbox, internalDate } = matched;
    const subject = parsed.subject || '(ไม่มีหัวข้อ)';
    const from = parsed.from ? (parsed.from.text || parsed.from.value?.[0]?.address || '') : '';
    const to = parsed.to ? (parsed.to.text || '') : '';
    const date = parsed.date || internalDate || new Date();
    const bodyText = parsed.text || '';
    const bodyHtml = parsed.html || '';

    const { primaryOtp, allCandidates } = extractOtp(subject, bodyText);
    const emailLinks = extractLinks(bodyText, bodyHtml);

    await db.updateAccount(shopId, id, {
      lastOtp: {
        code: primaryOtp || '',
        allOtps: allCandidates,
        links: emailLinks,
        subject,
        from,
        to,
        date: new Date(date).toISOString(),
        bodyText: bodyText.slice(0, 3000),
        bodyHtml: bodyHtml || `<pre style="white-space: pre-wrap;">${escapeHtml(bodyText)}</pre>`
      }
    });

    return res.json({
      success: true,
      hasEmail: true,
      folder: mailbox,
      accountEmail: account.email,
      accountApps: account.apps || [account.app || 'Other'],
      accountDuration: account.duration || '30_days',
      data: {
        seq,
        subject,
        from,
        to,
        date,
        otp: primaryOtp || '',
        allOtps: allCandidates,
        links: emailLinks,
        snippet: bodyText.slice(0, 300).trim(),
        bodyText,
        bodyHtml: bodyHtml || `<pre style="white-space: pre-wrap; font-family: inherit;">${escapeHtml(bodyText)}</pre>`
      }
    });

  } catch (err) {
    console.error('Targeted Gmail IMAP Error:', err);
    let errorMessage = err.message || 'ไม่สามารถเชื่อมต่ออีเมลได้';
    if (err.authenticationFailed || /invalid credentials|auth|login/i.test(errorMessage)) {
      errorMessage = `เข้าสู่ระบบ Gmail (${authUser}) ไม่สำเร็จ: กรุณาตรวจสอบว่าใช้ App Password 16 หลัก (ไม่ใช่รหัสปกติ) และเปิด IMAP ใน Gmail แล้ว`;
    } else if (/ENOTFOUND|ETIMEDOUT|ECONNREFUSED/i.test(errorMessage)) {
      errorMessage = `ไม่สามารถเชื่อมต่อ Mail Server (${host}:${port})`;
    }

    if (account.lastOtp && (account.lastOtp.code || (account.lastOtp.links && account.lastOtp.links.length > 0) || account.lastOtp.subject)) {
      return res.json(buildCachedOtpResponse(account));
    }

    return res.json({
      success: true,
      hasEmail: false,
      accountEmail: account.email,
      message: errorMessage
    });
  } finally {
    try {
      await client.logout();
    } catch (e) {}
  }
});

async function findRecentEmailsInMailbox(client, mailboxName, targetEmail, targetPrefix, maxScan = 50, maxReturn = 15) {
  let lock;
  try {
    lock = await client.getMailboxLock(mailboxName);
  } catch (e) {
    return [];
  }

  try {
    const totalMessages = client.mailbox.exists || 0;
    if (totalMessages === 0) return [];

    // Pass 1: ONE batched lightweight header fetch (instead of 50 sequential full downloads!)
    const checkCount = Math.min(maxScan, totalMessages);
    const startSeq = totalMessages - checkCount + 1;
    const candidates = [];

    for await (const msg of client.fetch(`${startSeq}:${totalMessages}`, {
      envelope: true,
      headers: MATCH_HEADER_FIELDS,
      internalDate: true
    })) {
      const score = scoreHeaderCandidate(msg, targetEmail, targetPrefix);
      if (score >= 1) {
        candidates.push({ seq: msg.seq, score });
      }
    }

    let selected = candidates.filter(c => c.score >= 3).sort((a, b) => b.seq - a.seq);
    if (selected.length === 0) {
      selected = candidates.filter(c => c.score < 3).sort((a, b) => b.seq - a.seq);
    }

    // Pass 2: Download full email body ONLY for matched messages!
    if (selected.length > 0) {
      return await fetchParsedEmailsBySeqs(client, mailboxName, selected.slice(0, maxReturn));
    }

    // Fallback for unusual forwards that only mention the Outlook email inside the body (INBOX newest 10)
    if (mailboxName === 'INBOX') {
      const bodyStart = Math.max(1, totalMessages - 9);
      const bodyMatches = [];
      for await (const msg of client.fetch(`${bodyStart}:${totalMessages}`, { source: true, internalDate: true })) {
        if (!msg || !msg.source) continue;
        try {
          const parsed = await simpleParser(msg.source);
          const score = scoreMessageMatch(parsed, targetEmail, targetPrefix);
          if (score >= 2) {
            const subject = parsed.subject || '(ไม่มีหัวข้อ)';
            const from = parsed.from ? (parsed.from.text || parsed.from.value?.[0]?.address || '') : '';
            const to = parsed.to ? (parsed.to.text || '') : '';
            const date = parsed.date || msg.internalDate || new Date();
            const bodyText = parsed.text || '';
            const bodyHtml = parsed.html || '';
            const { primaryOtp, allCandidates } = extractOtp(subject, bodyText);
            const emailLinks = extractLinks(bodyText, bodyHtml);
            bodyMatches.push({
              id: `${mailboxName}:${msg.seq}:${new Date(date).getTime()}`,
              seq: msg.seq,
              folder: mailboxName,
              matchScore: score,
              subject,
              from,
              to,
              date: new Date(date).toISOString(),
              otp: primaryOtp || '',
              allOtps: allCandidates,
              links: emailLinks,
              snippet: bodyText.replace(/\s+/g, ' ').trim().slice(0, 140),
              bodyText: bodyText.slice(0, 15000),
              bodyHtml: bodyHtml || `<pre style="white-space: pre-wrap; font-family: sans-serif;">${escapeHtml(bodyText)}</pre>`
            });
          }
        } catch (e) {}
      }
      return bodyMatches;
    }

    return [];
  } finally {
    lock.release();
  }
}

// Fetch list of forwarded emails for a specific Outlook/Hotmail account
app.post('/api/accounts/:id/inbox', requireAuth, async (req, res) => {
  const { id } = req.params;
  const shopId = req.user.shopId;
  const forceRefresh = Boolean(req.body && req.body.forceRefresh);
  const cacheKey = `${shopId}:${id}`;

  const account = await db.getAccountById(shopId, id);
  if (!account) {
    return res.status(404).json({ success: false, error: 'ไม่พบบัญชีที่ระบุในร้านของคุณ' });
  }

  // Return fast warm server cache when not explicitly refreshing
  if (!forceRefresh) {
    const cached = inboxMemoryCache.get(cacheKey);
    if (cached && (Date.now() - cached.cachedAt) < INBOX_CACHE_TTL_MS) {
      return res.json({
        ...cached.payload,
        fromCache: true,
        cachedAt: cached.cachedAt
      });
    }
  }

  const settings = await db.getSettings(shopId);
  const host = (settings.imapHost || 'imap.gmail.com').trim();
  const port = parseInt(settings.imapPort, 10) || 993;
  const authUser = (settings.catchAllEmail || '').trim();
  let authPass = (settings.catchAllPassword || '').trim();
  if (host.toLowerCase().includes('gmail')) {
    authPass = authPass.replace(/\s+/g, '');
  }

  if (!authUser || !authPass) {
    const cachedList = (account.lastOtp && account.lastOtp.subject) ? [{
      id: 'cached-latest',
      seq: 0,
      folder: 'Cached',
      matchScore: 2,
      subject: account.lastOtp.subject,
      from: account.lastOtp.from || '',
      to: account.email,
      date: account.lastOtp.date || new Date().toISOString(),
      otp: account.lastOtp.code || '',
      allOtps: account.lastOtp.allOtps || [],
      links: account.lastOtp.links || [],
      snippet: (account.lastOtp.bodyText || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      bodyText: account.lastOtp.bodyText || '',
      bodyHtml: account.lastOtp.bodyHtml || `<pre style="white-space: pre-wrap;">${escapeHtml(account.lastOtp.bodyText || '')}</pre>`
    }] : [];

    return res.json({
      success: true,
      needsSetup: true,
      accountEmail: account.email,
      total: cachedList.length,
      emails: cachedList,
      message: 'ยังไม่ได้ตั้งค่า Gmail กลางของร้าน — กรุณากดปุ่ม "Gmail กลาง" ด้านบน แล้วกรอกอีเมล Gmail กับ App Password 16 หลัก'
    });
  }

  const client = new ImapFlow({
    host,
    port,
    secure: true,
    auth: { user: authUser, pass: authPass },
    tls: { rejectUnauthorized: false },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000
  });

  try {
    await client.connect();

    const targetEmail = (account.email || '').toLowerCase();
    const targetPrefix = (account.emailPrefix || targetEmail.split('@')[0] || '').toLowerCase();

    const inboxMatches = await findRecentEmailsInMailbox(client, 'INBOX', targetEmail, targetPrefix, 50);

    let spamMatches = [];
    const spamCandidates = ['[Gmail]/Spam', 'Junk', 'Spam', '[Gmail]/จดหมายขยะ'];
    for (const folder of spamCandidates) {
      const found = await findRecentEmailsInMailbox(client, folder, targetEmail, targetPrefix, 25);
      if (found.length > 0) {
        spamMatches = found;
        break;
      }
    }

    let combined = [...inboxMatches, ...spamMatches];
    const strongMatches = combined.filter(m => m.matchScore >= 2);
    if (strongMatches.length > 0) {
      combined = strongMatches;
    }

    // Sort newest first & cap at 15 emails for snappy UI response
    combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const emails = combined.slice(0, 15);

    if (emails.length > 0) {
      const latest = emails[0];
      await db.updateAccount(shopId, id, {
        lastOtp: {
          code: latest.otp || '',
          allOtps: latest.allOtps || [],
          links: latest.links || [],
          subject: latest.subject,
          from: latest.from,
          to: latest.to,
          date: latest.date,
          bodyText: (latest.bodyText || '').slice(0, 3000),
          bodyHtml: latest.bodyHtml || ''
        }
      });
    }

    const payload = {
      success: true,
      accountEmail: account.email,
      total: emails.length,
      emails,
      message: emails.length === 0
        ? `ยังไม่พบจดหมายของ ${account.email} ใน INBOX หรือ Spam ของ Gmail กลาง (${authUser})`
        : ''
    };
    inboxMemoryCache.set(cacheKey, { payload, cachedAt: Date.now() });

    return res.json({
      ...payload,
      fromCache: false,
      cachedAt: Date.now()
    });

  } catch (err) {
    console.error('Account Inbox IMAP Error:', err);
    let errorMessage = err.message || 'ไม่สามารถเชื่อมต่อ Gmail ได้';
    if (err.authenticationFailed || /invalid credentials|auth|login/i.test(errorMessage)) {
      errorMessage = `เข้าสู่ระบบ Gmail (${authUser}) ไม่สำเร็จ: กรุณาตรวจสอบว่าใช้ App Password 16 หลัก และเปิด IMAP ใน Gmail แล้ว`;
    } else if (/ENOTFOUND|ETIMEDOUT|ECONNREFUSED/i.test(errorMessage)) {
      errorMessage = `ไม่สามารถเชื่อมต่อ Mail Server (${host}:${port})`;
    }
    return res.status(500).json({ success: false, error: errorMessage });
  } finally {
    try {
      await client.logout();
    } catch (e) {}
  }
});

// ====================================================================
// 5. UNIVERSAL / GENERAL IMAP API (Preserved)
// ====================================================================

const IGNORED_WORDS = new Set([
  'code', 'pass', 'word', 'mail', 'email', 'alert', 'login', 'token',
  'click', 'verify', 'link', 'check', 'enter', 'below', 'above', 'using',
  'please', 'google', 'steam', 'tiktok', 'apple', 'yahoo', 'secure', 'account',
  'security', 'access', 'device', 'signin', 'online', 'system'
]);

function extractOtp(subject, bodyText) {
  const combinedText = `${subject || ''}\n${bodyText || ''}`;
  const candidates = [];

  const googleRegex = /\b(G-\d{6})\b/g;
  let gMatch;
  while ((gMatch = googleRegex.exec(combinedText)) !== null) {
    const code = gMatch[1].trim();
    if (!candidates.includes(code)) candidates.push(code);
  }

  const keywordNumericRegexes = [
    /(?:code|otp|verification|verify|pin|passcode|token|รหัส|ยืนยัน|รหัสยืนยัน)[\s:=และคือ-]{1,20}(\d{4,8})\b/gi,
    /\b(\d{4,8})\s*(?:is your|คือรหัส|เป็นรหัส|คือ OTP|is the OTP|is your verification code|is your code)/gi
  ];

  for (const regex of keywordNumericRegexes) {
    let match;
    while ((match = regex.exec(combinedText)) !== null) {
      const code = match[1].trim();
      if (isValidOtpCode(code) && !candidates.includes(code)) {
        candidates.push(code);
      }
    }
  }

  const alphaKeywordRegex = /(?:steam guard(?:\s+code)?|security code|verification code|one-time code|รหัสยืนยัน|รหัสผ่านชั่วคราว)[\s:=และคือ-]{1,20}\b([A-Za-z0-9]{4,8})\b/gi;
  let alphaMatch;
  while ((alphaMatch = alphaKeywordRegex.exec(combinedText)) !== null) {
    const code = alphaMatch[1].trim();
    if (isValidOtpCode(code) && !candidates.includes(code)) {
      candidates.push(code);
    }
  }

  const generalDigitRegex = /\b(\d{4,8})\b/g;
  let genMatch;
  while ((genMatch = generalDigitRegex.exec(combinedText)) !== null) {
    const code = genMatch[1].trim();
    if (isValidOtpCode(code) && !candidates.includes(code)) {
      candidates.push(code);
    }
  }

  return {
    primaryOtp: candidates.length > 0 ? candidates[0] : null,
    allCandidates: candidates
  };
}

function isValidOtpCode(str) {
  if (!str) return false;
  const lower = str.toLowerCase();
  if (IGNORED_WORDS.has(lower)) return false;

  const num = parseInt(str, 10);
  if (!isNaN(num) && String(num) === str) {
    if (num >= 1990 && num <= 2035 && str.length === 4) return false;
    const ignoredPorts = ['993', '143', '3000', '8080', '8443', '465', '587'];
    if (ignoredPorts.includes(str)) return false;
  }

  if (/^[A-Za-z]+$/.test(str)) {
    if (str !== str.toUpperCase() || str.length < 5 || str.length > 6) {
      return false;
    }
  }

  return true;
}

function extractLinks(text, html) {
  const links = [];
  const seen = new Set();

  function addLink(url, label) {
    if (!url || typeof url !== 'string') return;
    const cleanUrl = url.trim().replace(/[>)"']+$/, '');
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) return;
    if (seen.has(cleanUrl)) return;

    const lower = cleanUrl.toLowerCase();
    // Exclude common noise / tracking links
    if (lower.includes('unsubscribe') || lower.includes('opt-out') || lower.includes('help.netflix.com') ||
        lower.includes('privacy') || lower.includes('terms') || lower.includes('support.google')) {
      return;
    }
    seen.add(cleanUrl);

    let cleanLabel = (label || '').replace(/<[^>]*>/g, '').trim();
    if (!cleanLabel || cleanLabel.length > 60 || cleanLabel.startsWith('http')) {
      if (lower.includes('netflix') && (lower.includes('travel') || lower.includes('verify') || lower.includes('household') || lower.includes('update'))) {
        cleanLabel = 'ยืนยันครัวเรือน Netflix';
      } else if (lower.includes('netflix')) {
        cleanLabel = 'เปิดลิงก์ Netflix';
      } else if (lower.includes('spotify')) {
        cleanLabel = 'ยืนยันอีเมล Spotify';
      } else if (lower.includes('canva')) {
        cleanLabel = 'ยืนยันเข้าสู่ระบบ Canva';
      } else if (lower.includes('youtube') || lower.includes('google')) {
        cleanLabel = 'ยืนยันบัญชี Google / YouTube';
      } else {
        cleanLabel = 'คลิกลิงก์ยืนยันในอีเมล';
      }
    }

    links.push({ url: cleanUrl, label: cleanLabel });
  }

  if (html) {
    const anchorRegex = /<a\s+(?:[^>]*?\s+)?href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi;
    let m;
    while ((m = anchorRegex.exec(html)) !== null) {
      addLink(m[1], m[2]);
    }
  }

  if (text) {
    const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
    let m;
    while ((m = urlRegex.exec(text)) !== null) {
      addLink(m[1], '');
    }
  }

  return links.slice(0, 5);
}

function resolveImapSettings(email, customHost, customPort, customSecure) {
  if (customHost && customHost.trim() !== '') {
    return {
      host: customHost.trim(),
      port: parseInt(customPort, 10) || 993,
      secure: customSecure !== undefined ? Boolean(customSecure) : true
    };
  }

  const parts = email.split('@');
  if (parts.length === 2) {
    const domain = parts[1].toLowerCase();
    if (domain.includes('bunnieschi')) {
      return { host: 'imap.secureserver.net', port: 993, secure: true };
    }
    if (domain.includes('gmail') || domain.includes('googlemail')) {
      return { host: 'imap.gmail.com', port: 993, secure: true };
    }
    if (domain.includes('outlook') || domain.includes('hotmail') || domain.includes('live')) {
      return { host: 'outlook.office365.com', port: 993, secure: true };
    }
    if (domain.includes('yahoo')) {
      return { host: 'imap.mail.yahoo.com', port: 993, secure: true };
    }
    if (domain.includes('icloud') || domain.includes('me.com')) {
      return { host: 'imap.mail.me.com', port: 993, secure: true };
    }
    return {
      host: `imap.${domain}`,
      port: 993,
      secure: true
    };
  }

  return { host: 'imap.gmail.com', port: 993, secure: true };
}

app.post('/api/fetch-latest', async (req, res) => {
  const { email, password, host, port = 993, secure = true, filterQuery = '' } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, error: 'กรุณากรอกอีเมลและรหัสผ่าน' });
  }

  const settings = resolveImapSettings(email, host, port, secure);

  const client = new ImapFlow({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: { user: email.trim(), pass: password.trim() },
    tls: { rejectUnauthorized: false },
    logger: false,
    connectionTimeout: 15000
  });

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');

    try {
      const totalMessages = client.mailbox.exists || 0;
      if (totalMessages === 0) {
        return res.json({ success: true, hasEmail: false, message: 'ไม่พบจดหมายในกล่องข้อความ' });
      }

      let targetSeq = totalMessages;
      if (filterQuery && filterQuery.trim()) {
        const queryTerm = filterQuery.trim();
        const searchResults = await client.search({
          or: [{ from: queryTerm }, { subject: queryTerm }, { body: queryTerm }]
        }, { uid: false });
        if (Array.isArray(searchResults) && searchResults.length > 0) {
          targetSeq = Math.max(...searchResults);
        } else {
          return res.json({ success: true, hasEmail: false, message: `ไม่พบจดหมายที่ตรงกับ: "${queryTerm}"` });
        }
      }

      const message = await client.fetchOne(targetSeq, { source: true, envelope: true });
      if (!message || !message.source) {
        return res.status(404).json({ success: false, error: 'ไม่สามารถดึงข้อมูลจดหมายได้' });
      }

      const parsed = await simpleParser(message.source);
      const subject = parsed.subject || '(ไม่มีหัวข้อ)';
      const from = parsed.from ? (parsed.from.text || '') : '';
      const date = parsed.date || new Date();
      const bodyText = parsed.text || '';
      const bodyHtml = parsed.html || '';

      const { primaryOtp, allCandidates } = extractOtp(subject, bodyText);

      return res.json({
        success: true,
        hasEmail: true,
        data: {
          subject,
          from,
          date,
          otp: primaryOtp,
          allOtps: allCandidates,
          snippet: bodyText.slice(0, 300).trim(),
          bodyText,
          bodyHtml: bodyHtml || `<pre style="white-space: pre-wrap;">${escapeHtml(bodyText)}</pre>`
        }
      });
    } finally {
      lock.release();
    }
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message || 'เชื่อมต่ออีเมลไม่สำเร็จ' });
  } finally {
    try { await client.logout(); } catch (e) {}
  }
});

function escapeHtml(text) {
  if (!text) return '';
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`===============================================`);
    console.log(`Bunnieschi Shop - Multi-tenant Hub Running`);
    console.log(`Server URL: http://localhost:${PORT}`);
    console.log(`Register Portal: http://localhost:${PORT}/register.html`);
    console.log(`Default Login: admin@bunnieschi.com / bunnies123`);
    console.log(`===============================================`);
  });
}

module.exports = app;
module.exports.extractOtp = extractOtp;
module.exports.resolveImapSettings = resolveImapSettings;

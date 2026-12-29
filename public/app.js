// Bunnieschi Shop - Cute Cafe Multi-Tenant Client Application Logic

let AUTH_TOKEN = localStorage.getItem('bunnieschi_token') || '';
let currentShop = null;
let currentAccounts = [];
let availableApps = [];
let currentFilterApp = 'all';
let currentFilterDuration = 'all';
let currentSearchTerm = '';
let activeTargetAccountId = null;
let targetAutoRefreshTimer = null;

// Multi-select state for Create Account modal
let createSelectedApps = new Set(['Netflix']);
let createSelectedDuration = '1_day';

// DOM Elements - Auth & Nav
const loginSection = document.getElementById('loginSection');
const mainApp = document.getElementById('mainApp');
const loginForm = document.getElementById('loginForm');
const loginUser = document.getElementById('loginUser');
const loginPass = document.getElementById('loginPass');
const loginError = document.getElementById('loginError');
const loginErrorText = document.getElementById('loginErrorText');
const btnLogout = document.getElementById('btnLogout');
const navTabAccounts = document.getElementById('navTabAccounts');
const navTabUniversal = document.getElementById('navTabUniversal');
const viewAccounts = document.getElementById('viewAccounts');
const viewUniversal = document.getElementById('viewUniversal');
const headerShopName = document.getElementById('headerShopName');
const heroShopName = document.getElementById('heroShopName');

// DOM Elements - Dashboard Stats & Breakdown
const statTotal = document.getElementById('statTotal');
const statNetflix = document.getElementById('statNetflix');
const statSpotify = document.getElementById('statSpotify');
const statCanva = document.getElementById('statCanva');
const statYoutube = document.getElementById('statYoutube');
const statOther = document.getElementById('statOther');

const durationBreakdownCard = document.getElementById('durationBreakdownCard');
const breakdownAppName = document.getElementById('breakdownAppName');
const breakdownAppTotal = document.getElementById('breakdownAppTotal');
const breakdownDay1 = document.getElementById('breakdownDay1');
const breakdownDay7 = document.getElementById('breakdownDay7');
const breakdownDay30 = document.getElementById('breakdownDay30');
const breakdownDayOther = document.getElementById('breakdownDayOther');

// Filter & Table
const accountSearchInput = document.getElementById('accountSearchInput');
const durationFilterSelect = document.getElementById('durationFilterSelect');
const appFilterChipsList = document.getElementById('appFilterChipsList');
const accountsTableBody = document.getElementById('accountsTableBody');
const btnOpenCreateModal = document.getElementById('btnOpenCreateModal');

// Create Account Modal
const modalCreateAccount = document.getElementById('modalCreateAccount');
const btnCloseCreateModal = document.getElementById('btnCloseCreateModal');
const createAccountForm = document.getElementById('createAccountForm');
const inputEmailPrefix = document.getElementById('inputEmailPrefix');
const inputAccountPassword = document.getElementById('inputAccountPassword');
const inputAccountNote = document.getElementById('inputAccountNote');
const btnRandomPrefix = document.getElementById('btnRandomPrefix');
const btnRandomPassword = document.getElementById('btnRandomPassword');
const durationOptionsContainer = document.getElementById('durationOptionsContainer');
const customDurationInputBox = document.getElementById('customDurationInputBox');
const inputCustomDuration = document.getElementById('inputCustomDuration');
const multiAppSelectorList = document.getElementById('multiAppSelectorList');
const btnOpenAddCustomApp = document.getElementById('btnOpenAddCustomApp');

// Add Custom App Modal
const modalAddApp = document.getElementById('modalAddApp');
const btnCloseAddApp = document.getElementById('btnCloseAddApp');
const addAppForm = document.getElementById('addAppForm');
const inputNewAppName = document.getElementById('inputNewAppName');

// Targeted OTP Modal
const modalTargetedOtp = document.getElementById('modalTargetedOtp');
const btnCloseTargetedOtp = document.getElementById('btnCloseTargetedOtp');
const targetEmailTitle = document.getElementById('targetEmailTitle');
const targetAppTag = document.getElementById('targetAppTag');
const targetOtpLoading = document.getElementById('targetOtpLoading');
const targetOtpResult = document.getElementById('targetOtpResult');
const targetOtpEmpty = document.getElementById('targetOtpEmpty');
const targetEmptyMessage = document.getElementById('targetEmptyMessage');
const targetOtpValue = document.getElementById('targetOtpValue');
const btnCopyTargetOtp = document.getElementById('btnCopyTargetOtp');
const targetCopyBtnText = document.getElementById('targetCopyBtnText');
const targetEmailDetails = document.getElementById('targetEmailDetails');
const targetSubject = document.getElementById('targetSubject');
const targetFrom = document.getElementById('targetFrom');
const targetDate = document.getElementById('targetDate');
const btnRetryTargetOtp = document.getElementById('btnRetryTargetOtp');
const chkTargetAutoRefresh = document.getElementById('chkTargetAutoRefresh');

// Domain Settings Modal
const modalDomainSettings = document.getElementById('modalDomainSettings');
const btnOpenDomainSettings = document.getElementById('btnOpenDomainSettings');
const btnCloseDomainSettings = document.getElementById('btnCloseDomainSettings');
const domainSettingsForm = document.getElementById('domainSettingsForm');
const setImapHost = document.getElementById('setImapHost');
const setImapPort = document.getElementById('setImapPort');
const setUseCatchAll = document.getElementById('setUseCatchAll');
const catchAllInputs = document.getElementById('catchAllInputs');
const setCatchAllEmail = document.getElementById('setCatchAllEmail');
const setCatchAllPassword = document.getElementById('setCatchAllPassword');
const savedPassHint = document.getElementById('savedPassHint');
const btnTestImap = document.getElementById('btnTestImap');
const imapTestStatus = document.getElementById('imapTestStatus');
const heroGmailBadgeBtn = document.getElementById('heroGmailBadgeBtn');
const heroGmailStatus = document.getElementById('heroGmailStatus');
const heroGmailIcon = document.getElementById('heroGmailIcon');

// Change Password Modal
const modalChangePass = document.getElementById('modalChangePass');
const btnOpenChangePass = document.getElementById('btnOpenChangePass');
const btnCloseChangePass = document.getElementById('btnCloseChangePass');
const changePassForm = document.getElementById('changePassForm');
const chgCurrentPass = document.getElementById('chgCurrentPass');
const chgNewUser = document.getElementById('chgNewUser');
const chgNewPass = document.getElementById('chgNewPass');
const toastContainer = document.getElementById('toastContainer');

// Universal Tab Elements
const emailInput = document.getElementById('emailInput');
const passwordInput = document.getElementById('passwordInput');
const filterQuery = document.getElementById('filterQuery');
const btnFetchLatest = document.getElementById('btnFetchLatest');
const fetchIcon = document.getElementById('fetchIcon');
const fetchBtnText = document.getElementById('fetchBtnText');
const otpPlaceholder = document.getElementById('otpPlaceholder');
const otpFoundBox = document.getElementById('otpFoundBox');
const otpCode = document.getElementById('otpCode');
const btnCopyOtp = document.getElementById('btnCopyOtp');
const copyBtnText = document.getElementById('copyBtnText');
const emailMetaSection = document.getElementById('emailMetaSection');
const emailSubject = document.getElementById('emailSubject');
const emailFrom = document.getElementById('emailFrom');
const emailDate = document.getElementById('emailDate');

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  if (window.lucide) lucide.createIcons();
  setupEventListeners();
  await checkAuth();
});

function setupEventListeners() {
  loginForm.addEventListener('submit', handleLogin);
  btnLogout.addEventListener('click', handleLogout);

  navTabAccounts.addEventListener('click', () => switchTab('accounts'));
  navTabUniversal.addEventListener('click', () => switchTab('universal'));

  // Search input
  let searchTimeout = null;
  accountSearchInput.addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      currentSearchTerm = e.target.value.trim();
      renderAccountsTable();
    }, 200);
  });

  // Duration Filter
  durationFilterSelect.addEventListener('change', (e) => {
    currentFilterDuration = e.target.value;
    renderAccountsTable();
  });

  // Create Modal
  btnOpenCreateModal.addEventListener('click', () => {
    modalCreateAccount.classList.remove('hidden');
    inputEmailPrefix.focus();
  });
  btnCloseCreateModal.addEventListener('click', () => modalCreateAccount.classList.add('hidden'));
  modalCreateAccount.addEventListener('click', (e) => {
    if (e.target === modalCreateAccount) modalCreateAccount.classList.add('hidden');
  });

  // Quick domain buttons (@outlook.com, @hotmail.com, @live.com)
  document.querySelectorAll('.btn-quick-domain').forEach(btn => {
    btn.addEventListener('click', () => {
      const domain = btn.getAttribute('data-domain');
      const currentVal = inputEmailPrefix.value.trim();
      const baseName = currentVal.includes('@') ? currentVal.split('@')[0] : currentVal;
      inputEmailPrefix.value = baseName ? `${baseName}@${domain}` : `@${domain}`;
      inputEmailPrefix.focus();
      if (!baseName) {
        inputEmailPrefix.setSelectionRange(0, 0);
      }
    });
  });

  // Auto-split pasted "email:password" or "email|password"
  inputEmailPrefix.addEventListener('paste', (e) => {
    const text = (e.clipboardData || window.clipboardData).getData('text').trim();
    if (text && text.includes('@') && (text.includes('|') || text.includes(':'))) {
      const sep = text.includes('|') ? '|' : ':';
      const parts = text.split(sep);
      if (parts.length >= 2 && parts[0].includes('@') && parts[1].trim()) {
        e.preventDefault();
        inputEmailPrefix.value = parts[0].trim();
        inputAccountPassword.value = parts[1].trim();
        showToast('แยกอีเมลและรหัสผ่านให้อัตโนมัติแล้ว', 'info');
      }
    }
  });

  if (btnRandomPrefix) {
    btnRandomPrefix.addEventListener('click', () => {
      const prefixes = ['netflix_th', 'bunnies_acc', 'vip_mail', 'shop_mail'];
      inputEmailPrefix.value = prefixes[Math.floor(Math.random() * prefixes.length)] + Math.floor(100 + Math.random() * 900) + '@outlook.com';
    });
  }

  btnRandomPassword.addEventListener('click', () => {
    inputAccountPassword.value = generateStrongPassword();
    showToast('สุ่มรหัสผ่านปลอดภัยเรียบร้อย', 'info');
  });

  // Duration Selector in Create Modal
  durationOptionsContainer.querySelectorAll('.duration-card').forEach(card => {
    card.addEventListener('click', () => {
      durationOptionsContainer.querySelectorAll('.duration-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      createSelectedDuration = card.getAttribute('data-duration');
      customDurationInputBox.classList.toggle('hidden', createSelectedDuration !== 'other');
      if (createSelectedDuration === 'other') {
        inputCustomDuration.focus();
      }
    });
  });

  // Add Custom App modal
  btnOpenAddCustomApp.addEventListener('click', () => {
    modalAddApp.classList.remove('hidden');
    inputNewAppName.focus();
  });
  btnCloseAddApp.addEventListener('click', () => modalAddApp.classList.add('hidden'));
  modalAddApp.addEventListener('click', (e) => {
    if (e.target === modalAddApp) modalAddApp.classList.add('hidden');
  });
  addAppForm.addEventListener('submit', handleAddCustomApp);

  createAccountForm.addEventListener('submit', handleCreateAccount);

  // Targeted OTP modal
  btnCloseTargetedOtp.addEventListener('click', closeTargetedOtpModal);
  modalTargetedOtp.addEventListener('click', (e) => {
    if (e.target === modalTargetedOtp) closeTargetedOtpModal();
  });
  btnRetryTargetOtp.addEventListener('click', () => {
    if (activeTargetAccountId) fetchTargetedOtp(activeTargetAccountId);
  });
  btnCopyTargetOtp.addEventListener('click', () => {
    copyToClipboard(targetOtpValue.textContent.trim(), 'คัดลอกรหัส OTP เรียบร้อย');
  });
  chkTargetAutoRefresh.addEventListener('change', (e) => {
    if (e.target.checked) startTargetAutoRefresh();
    else stopTargetAutoRefresh();
  });

  const btnToggleFullEmail = document.getElementById('btnToggleFullEmail');
  const targetFullEmailBox = document.getElementById('targetFullEmailBox');
  const iconFullEmailChevron = document.getElementById('iconFullEmailChevron');
  if (btnToggleFullEmail && targetFullEmailBox) {
    btnToggleFullEmail.addEventListener('click', () => {
      const isHidden = targetFullEmailBox.classList.contains('hidden');
      if (isHidden) {
        targetFullEmailBox.classList.remove('hidden');
        if (iconFullEmailChevron) iconFullEmailChevron.style.transform = 'rotate(180deg)';
      } else {
        targetFullEmailBox.classList.add('hidden');
        if (iconFullEmailChevron) iconFullEmailChevron.style.transform = 'rotate(0deg)';
      }
    });
  }

  // Central Gmail Settings
  btnOpenDomainSettings.addEventListener('click', openDomainSettingsModal);
  if (heroGmailBadgeBtn) heroGmailBadgeBtn.addEventListener('click', openDomainSettingsModal);
  if (btnTestImap) btnTestImap.addEventListener('click', handleTestImap);
  btnCloseDomainSettings.addEventListener('click', () => modalDomainSettings.classList.add('hidden'));
  modalDomainSettings.addEventListener('click', (e) => {
    if (e.target === modalDomainSettings) modalDomainSettings.classList.add('hidden');
  });
  setUseCatchAll.addEventListener('change', (e) => {
    catchAllInputs.classList.toggle('hidden', !e.target.checked);
  });
  domainSettingsForm.addEventListener('submit', handleSaveSettings);

  // Change Password
  btnOpenChangePass.addEventListener('click', () => modalChangePass.classList.remove('hidden'));
  btnCloseChangePass.addEventListener('click', () => modalChangePass.classList.add('hidden'));
  modalChangePass.addEventListener('click', (e) => {
    if (e.target === modalChangePass) modalChangePass.classList.add('hidden');
  });
  changePassForm.addEventListener('submit', handleChangePassword);

  // Universal OTP Fetch
  btnFetchLatest.addEventListener('click', fetchUniversalLatest);
  btnCopyOtp.addEventListener('click', () => {
    copyToClipboard(otpCode.textContent.trim(), 'คัดลอกรหัส OTP เรียบร้อย');
  });

  // Change Shop Profile Avatar from Dashboard
  const heroAvatarInput = document.getElementById('heroAvatarInput');
  if (heroAvatarInput) {
    heroAvatarInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;

      if (!file.type.startsWith('image/')) {
        showToast('กรุณาเลือกไฟล์รูปภาพเท่านั้น', 'error');
        return;
      }

      showToast('กำลังประมวลผลรูปโปรไฟล์...', 'info');

      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = async () => {
          const canvas = document.createElement('canvas');
          const maxDim = 256;
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > maxDim) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            }
          } else {
            if (height > maxDim) {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const base64Avatar = canvas.toDataURL('image/jpeg', 0.85);

          try {
            const res = await fetch('/api/shop/profile', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${AUTH_TOKEN}`
              },
              body: JSON.stringify({ avatar: base64Avatar })
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
              throw new Error(data.error || 'อัปเดตรูปไม่สำเร็จ');
            }

            if (currentShop) currentShop.avatar = base64Avatar;
            applyShopBranding(currentShop);
            showToast('อัปเดตรูปโปรไฟล์ร้านค้าเรียบร้อยแล้ว', 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    });
  }
}

function generateStrongPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  let pass = '';
  for (let i = 0; i < 12; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

function switchTab(tab) {
  if (tab === 'accounts') {
    navTabAccounts.className = 'px-3.5 py-1.5 rounded-full bg-white text-[#5D4037] shadow-sm text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap';
    navTabUniversal.className = 'px-3.5 py-1.5 rounded-full text-[#8D6E63] hover:text-[#5D4037] text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap';
    viewAccounts.classList.remove('hidden');
    viewUniversal.classList.add('hidden');
    loadAccounts();
  } else {
    navTabUniversal.className = 'px-3.5 py-1.5 rounded-full bg-white text-[#5D4037] shadow-sm text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap';
    navTabAccounts.className = 'px-3.5 py-1.5 rounded-full text-[#8D6E63] hover:text-[#5D4037] text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap';
    viewUniversal.classList.remove('hidden');
    viewAccounts.classList.add('hidden');
  }
  if (window.lucide) lucide.createIcons();
}

// ==========================================
// AUTHENTICATION LOGIC (Multi-Tenant)
// ==========================================

async function checkAuth() {
  if (!AUTH_TOKEN) {
    showLoginView();
    return;
  }

  try {
    const res = await fetch('/api/auth/check', {
      headers: { 'Authorization': `Bearer ${AUTH_TOKEN}` }
    });
    const data = await res.json();
    if (data.authenticated && data.shop) {
      currentShop = data.shop;
      applyShopBranding(data.shop);
      showDashboardView();
      await loadGmailStatusBadge();
      await loadAppPresets();
      await loadAccounts();
    } else {
      showLoginView();
    }
  } catch (err) {
    showLoginView();
  }
}

const BANNER_PRESETS = {
  bakery: 'linear-gradient(125deg, #FFDEE9 0%, #FFE8CC 32%, #FFF8E7 56%, #E0F2FE 82%, #FFD9CE 100%)',
  strawberry: 'linear-gradient(125deg, #FFE4EC 0%, #FFC8DD 48%, #FFF0F6 100%)',
  matcha: 'linear-gradient(125deg, #DCFCE7 0%, #FEF9C3 52%, #FFFDF5 100%)',
  lavender: 'linear-gradient(125deg, #EDE9FE 0%, #FCE7F3 52%, #E0F2FE 100%)'
};

const DEFAULT_SUBTITLE = 'คลังเมล Outlook / Hotmail และเปิดอ่านจดหมาย / ดึงรหัส OTP ผ่าน Gmail กลาง';
const DEFAULT_NOTICE = 'คลิก “ดูเมล” เพื่อเปิดอ่านจดหมายทั้งหมดที่ Forward มา หรือกด “ดึง OTP” เพื่อคัดลอกรหัสและลิงก์ยืนยันทันที';

function applyShopBranding(shop) {
  if (!shop) return;
  const shopName = shop.shopName || 'Bunnieschi Shop';
  headerShopName.textContent = shopName;
  heroShopName.textContent = shopName;

  const badgeEl = document.getElementById('heroShopBadge');
  if (badgeEl) {
    const badgeText = shop.badge !== undefined && shop.badge !== null ? String(shop.badge).trim() : 'メール管理';
    if (badgeText) {
      badgeEl.textContent = badgeText;
      badgeEl.classList.remove('hidden');
    } else {
      badgeEl.classList.add('hidden');
    }
  }

  const subtitleEl = document.getElementById('heroShopSubtitle');
  if (subtitleEl) {
    subtitleEl.textContent = (shop.subtitle && shop.subtitle.trim()) ? shop.subtitle.trim() : DEFAULT_SUBTITLE;
  }

  const noticeEl = document.getElementById('heroShopNotice');
  if (noticeEl) {
    noticeEl.textContent = (shop.notice && shop.notice.trim()) ? shop.notice.trim() : DEFAULT_NOTICE;
  }

  const heroBannerContainer = document.getElementById('heroBannerContainer');
  const heroBannerImg = document.getElementById('heroBannerImg');
  const presetCss = BANNER_PRESETS[shop.bannerPreset] || BANNER_PRESETS.bakery;
  if (heroBannerContainer) {
    heroBannerContainer.style.background = presetCss;
  }
  if (heroBannerImg) {
    if (shop.banner) {
      heroBannerImg.src = shop.banner;
      heroBannerImg.classList.remove('hidden');
    } else {
      heroBannerImg.src = '';
      heroBannerImg.classList.add('hidden');
    }
  }

  const heroShopAvatar = document.getElementById('heroShopAvatar');
  const heroDefaultIcon = document.getElementById('heroDefaultIcon');
  if (heroShopAvatar && heroDefaultIcon) {
    if (shop.avatar) {
      heroShopAvatar.src = shop.avatar;
      heroShopAvatar.classList.remove('hidden');
      heroDefaultIcon.classList.add('hidden');
    } else {
      heroShopAvatar.src = '';
      heroShopAvatar.classList.add('hidden');
      heroDefaultIcon.classList.remove('hidden');
    }
  }
}

async function handleLogin(e) {
  e.preventDefault();
  loginError.classList.add('hidden');

  const username = loginUser.value.trim();
  const password = loginPass.value.trim();

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });

    const contentType = res.headers.get('content-type') || '';
    let data;
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      const rawText = await res.text();
      if (res.status === 404) {
        throw new Error('ไม่พบปลายทาง API บน Server (404 Not Found) - กรุณาตรวจสอบว่าได้อัปเดตไฟล์ vercel.json และโฟลเดอร์ api ขึ้น GitHub แล้ว');
      }
      throw new Error(`เซิร์ฟเวอร์ส่งการตอบกลับที่ไม่ถูกต้อง (HTTP ${res.status}): ${rawText.slice(0, 100)}`);
    }

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }

    AUTH_TOKEN = data.token;
    localStorage.setItem('bunnieschi_token', AUTH_TOKEN);
    currentShop = data.shop;
    applyShopBranding(data.shop);
    showDashboardView();
    await loadGmailStatusBadge();
    await loadAppPresets();
    await loadAccounts();
    showToast(`เข้าสู่ระบบร้าน "${data.shop.shopName}" สำเร็จ`, 'success');
  } catch (err) {
    loginErrorText.textContent = err.message;
    loginError.classList.remove('hidden');
  }
}

async function handleLogout() {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${AUTH_TOKEN}` }
    });
  } catch (e) {}

  AUTH_TOKEN = '';
  currentShop = null;
  localStorage.removeItem('bunnieschi_token');
  try {
    sessionStorage.removeItem('bunnieschi_inbox_cache');
    if (typeof inboxClientCache !== 'undefined') inboxClientCache.clear();
  } catch (e) {}
  showLoginView();
  showToast('ออกจากระบบเรียบร้อย', 'info');
}

function showLoginView() {
  loginSection.classList.remove('hidden');
  mainApp.classList.add('hidden');
  loginPass.value = '';
}

function showDashboardView() {
  loginSection.classList.add('hidden');
  mainApp.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

async function handleChangePassword(e) {
  e.preventDefault();
  const currentPassword = chgCurrentPass.value.trim();
  const newUsername = chgNewUser.value.trim();
  const newPassword = chgNewPass.value.trim();

  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AUTH_TOKEN}`
      },
      body: JSON.stringify({ currentPassword, newUsername, newPassword })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'เปลี่ยนรหัสผ่านไม่สำเร็จ');

    showToast('เปลี่ยนรหัสผ่านสำเร็จแล้ว', 'success');
    modalChangePass.classList.add('hidden');
    changePassForm.reset();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ==========================================
// APP PRESETS & MULTI-SELECT SETUP
// ==========================================

async function loadAppPresets() {
  try {
    const res = await fetch('/api/app-presets', {
      headers: { 'Authorization': `Bearer ${AUTH_TOKEN}` }
    });
    const data = await res.json();
    availableApps = data.apps || ['Netflix', 'Spotify', 'Canva Pro', 'YouTube Premium'];
    renderFilterChips();
    renderMultiAppSelector();
  } catch (e) {
    availableApps = ['Netflix', 'Spotify', 'Canva Pro', 'YouTube Premium'];
  }
}

function renderFilterChips() {
  appFilterChipsList.innerHTML = '';

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `app-chip px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-all ${
    currentFilterApp === 'all'
      ? 'bg-white text-[#5D4037] shadow-sm font-bold'
      : 'text-[#8D6E63] hover:text-[#5D4037] font-semibold'
  }`;
  allBtn.textContent = 'ทั้งหมด';
  allBtn.addEventListener('click', () => {
    currentFilterApp = 'all';
    durationBreakdownCard.classList.add('hidden');
    renderFilterChips();
    renderAccountsTable();
  });
  appFilterChipsList.appendChild(allBtn);

  availableApps.forEach(appName => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSelected = currentFilterApp.toLowerCase() === appName.toLowerCase();
    btn.className = `app-chip px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-all ${
      isSelected
        ? 'bg-white text-[#5D4037] shadow-sm font-bold'
        : 'text-[#8D6E63] hover:text-[#5D4037] font-semibold'
    }`;
    btn.textContent = appName;
    btn.addEventListener('click', () => {
      currentFilterApp = appName;
      updateDurationBreakdown(appName);
      renderFilterChips();
      renderAccountsTable();
    });
    appFilterChipsList.appendChild(btn);
  });
}

function renderMultiAppSelector() {
  multiAppSelectorList.innerHTML = '';
  availableApps.forEach(appName => {
    const isChecked = createSelectedApps.has(appName);
    const badge = document.createElement('div');
    badge.className = `app-select-badge px-2.5 py-1 text-xs flex items-center gap-1.5 ${
      isChecked ? 'selected' : 'text-[#5D4037]'
    }`;
    badge.innerHTML = `
      <i data-lucide="${isChecked ? 'check-square' : 'square'}" class="w-3.5 h-3.5 ${isChecked ? 'text-[#5D4037]' : 'text-[#8D6E63]'}"></i>
      <span>${escapeHtml(appName)}</span>
    `;

    badge.addEventListener('click', () => {
      if (createSelectedApps.has(appName)) {
        createSelectedApps.delete(appName);
      } else {
        createSelectedApps.add(appName);
      }
      renderMultiAppSelector();
    });

    multiAppSelectorList.appendChild(badge);
  });

  if (window.lucide) lucide.createIcons();
}

async function handleAddCustomApp(e) {
  e.preventDefault();
  const newName = inputNewAppName.value.trim();
  if (!newName) return;

  try {
    const res = await fetch('/api/app-presets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AUTH_TOKEN}`
      },
      body: JSON.stringify({ name: newName })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'เพิ่มแอปไม่สำเร็จ');

    availableApps = data.apps;
    createSelectedApps.add(newName);
    renderFilterChips();
    renderMultiAppSelector();
    modalAddApp.classList.add('hidden');
    addAppForm.reset();
    showToast(`เพิ่มแอป "${newName}" เรียบร้อย`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ==========================================
// ACCOUNTS CRUD & DURATION BREAKDOWN STATS
// ==========================================

async function loadAccounts() {
  try {
    const res = await fetch('/api/accounts', {
      headers: { 'Authorization': `Bearer ${AUTH_TOKEN}` }
    });
    if (res.status === 401) {
      showLoginView();
      return;
    }
    const data = await res.json();
    currentAccounts = data.accounts || [];
    updateStatistics();
    if (currentFilterApp !== 'all') {
      updateDurationBreakdown(currentFilterApp);
    }
    renderAccountsTable();
  } catch (err) {
    console.error('Failed to load accounts:', err);
  }
}

function updateStatistics() {
  statTotal.textContent = currentAccounts.length;

  const countForApp = (term) => currentAccounts.filter(a => {
    const appsList = Array.isArray(a.apps) ? a.apps : [a.app || ''];
    return appsList.some(app => app.toLowerCase().includes(term.toLowerCase()));
  }).length;

  statNetflix.textContent = countForApp('netflix');
  statSpotify.textContent = countForApp('spotify');
  statCanva.textContent = countForApp('canva');
  statYoutube.textContent = countForApp('youtube');

  statOther.textContent = currentAccounts.filter(a => {
    const appsList = Array.isArray(a.apps) ? a.apps : [a.app || ''];
    return !appsList.some(app => {
      const lower = app.toLowerCase();
      return lower.includes('netflix') || lower.includes('spotify') || lower.includes('canva') || lower.includes('youtube');
    });
  }).length;
}

function updateDurationBreakdown(appName) {
  const matchingAccounts = currentAccounts.filter(a => {
    const appsList = Array.isArray(a.apps) ? a.apps : [a.app || ''];
    return appsList.some(app => app.toLowerCase() === appName.toLowerCase());
  });

  breakdownAppName.textContent = appName;
  breakdownAppTotal.textContent = `รวม ${matchingAccounts.length} บัญชี`;

  const d1 = matchingAccounts.filter(a => a.duration === '1_day').length;
  const d7 = matchingAccounts.filter(a => a.duration === '7_days').length;
  const d30 = matchingAccounts.filter(a => !a.duration || a.duration === '30_days').length;
  const dOther = matchingAccounts.filter(a => a.duration === 'other').length;

  breakdownDay1.textContent = d1;
  breakdownDay7.textContent = d7;
  breakdownDay30.textContent = d30;
  breakdownDayOther.textContent = dOther;

  durationBreakdownCard.classList.remove('hidden');
}

function renderAccountsTable() {
  let filtered = currentAccounts;

  if (currentFilterApp && currentFilterApp !== 'all') {
    filtered = filtered.filter(a => {
      const appsList = Array.isArray(a.apps) ? a.apps : [a.app || ''];
      return appsList.some(app => app.toLowerCase() === currentFilterApp.toLowerCase());
    });
  }

  if (currentFilterDuration && currentFilterDuration !== 'all') {
    filtered = filtered.filter(a => {
      if (currentFilterDuration === '30_days') {
        return !a.duration || a.duration === '30_days';
      }
      return a.duration === currentFilterDuration;
    });
  }

  if (currentSearchTerm) {
    const term = currentSearchTerm.toLowerCase();
    filtered = filtered.filter(a => {
      const emailMatch = a.email && a.email.toLowerCase().includes(term);
      const noteMatch = a.note && a.note.toLowerCase().includes(term);
      const appsList = Array.isArray(a.apps) ? a.apps : [a.app || ''];
      const appMatch = appsList.some(app => app.toLowerCase().includes(term));
      return emailMatch || noteMatch || appMatch;
    });
  }

  if (filtered.length === 0) {
    accountsTableBody.innerHTML = `
      <tr>
        <td colspan="8" class="py-12 text-center text-[#8D6E63]">
          <div class="flex flex-col items-center justify-center gap-2">
            <i data-lucide="inbox" class="w-8 h-8 text-[#8D6E63]"></i>
            <span>ไม่พบบัญชีที่ตรงกับเงื่อนไขในร้านของคุณ</span>
          </div>
        </td>
      </tr>
    `;
    if (window.lucide) lucide.createIcons();
    return;
  }

  accountsTableBody.innerHTML = '';
  filtered.forEach(acc => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-[#FFF8F3]/40 transition-colors';

    const durationBadge = formatDurationBadge(acc.duration, acc.durationCustom);

    const appsList = Array.isArray(acc.apps) && acc.apps.length > 0 ? acc.apps : [acc.app || 'Other'];
    const appsBadgesHtml = appsList.map(app => `
      <span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold border border-[#E8DCCF] bg-[#FFF0EB] text-[#5D4037]">
        ${escapeHtml(app)}
      </span>
    `).join(' ');

    tr.innerHTML = `
      <!-- Email -->
      <td class="py-3 px-4 font-mono">
        <div class="flex items-center gap-1.5">
          <span class="font-bold text-[#5D4037] select-all">${escapeHtml(acc.email)}</span>
          <button type="button" class="btn-copy-email text-[#8D6E63] hover:text-[#5D4037] p-1 rounded" title="คัดลอกอีเมล">
            <i data-lucide="copy" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </td>

      <!-- Password -->
      <td class="py-3 px-4 font-mono">
        <div class="flex items-center gap-1.5">
          <span class="acc-pass-masked text-[#8D6E63]">••••••••</span>
          <span class="acc-pass-raw hidden text-[#4E342E] select-all font-bold">${escapeHtml(acc.password)}</span>
          <button type="button" class="btn-toggle-pass text-[#8D6E63] hover:text-[#5D4037] p-1" title="ดู/ซ่อนรหัสผ่าน">
            <i data-lucide="eye" class="w-3.5 h-3.5"></i>
          </button>
          <button type="button" class="btn-copy-pass text-[#8D6E63] hover:text-[#E5989B] p-1" title="คัดลอกรหัสผ่าน">
            <i data-lucide="copy" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </td>

      <!-- Multi-Apps -->
      <td class="py-3 px-4">
        <div class="flex flex-wrap gap-1 max-w-xs">
          ${appsBadgesHtml}
        </div>
      </td>

      <!-- Duration -->
      <td class="py-3 px-4">
        ${durationBadge}
      </td>

      <!-- Note / Customer -->
      <td class="py-3 px-4 text-[#4E342E] max-w-xs truncate">
        ${escapeHtml(acc.note || '-')}
      </td>

      <!-- Status -->
      <td class="py-3 px-4">
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
          acc.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'
        }">
          <span class="w-1.5 h-1.5 rounded-full ${acc.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'}"></span>
          <span>${acc.status === 'active' ? 'ใช้งานอยู่' : 'สำรองไว้'}</span>
        </span>
      </td>

      <!-- Last OTP -->
      <td class="py-3 px-4 font-mono">
        ${
          acc.lastOtp && acc.lastOtp.code
            ? `<button type="button" class="btn-copy-last-otp px-2 py-0.5 rounded-lg bg-[#FFF8F3] border border-[#FFD9CE] text-[#5D4037] font-bold text-xs hover:bg-[#FFEFE8] transition-all flex items-center gap-1" title="คลิกเพื่อคัดลอก OTP">
                <span>${escapeHtml(acc.lastOtp.code)}</span>
                <i data-lucide="copy" class="w-3 h-3 text-[#5D4037]"></i>
              </button>`
            : (acc.lastOtp && Array.isArray(acc.lastOtp.links) && acc.lastOtp.links.length > 0)
              ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF0EB] border border-[#FFB4A2] text-[#E5989B] font-bold text-[10px]">มีลิงก์ยืนยัน</span>`
              : `<span class="text-[#8D6E63] text-[11px]">-</span>`
        }
      </td>

      <!-- Actions -->
      <td class="py-3 px-4 text-right">
        <div class="flex items-center justify-end gap-1.5">
          <button type="button" class="btn-view-inbox px-2.5 py-1.5 bg-[#FFFDF5] hover:bg-[#FFF0EB] text-[#5D4037] border border-[#E8DCCF] rounded-full font-bold text-xs shadow-sm transition-all flex items-center gap-1 whitespace-nowrap" title="เปิดดูจดหมายที่ Forward มาจากเมลนี้">
            <i data-lucide="inbox" class="w-3.5 h-3.5"></i>
            <span>ดูเมล</span>
          </button>
          <button type="button" class="btn-fetch-otp px-3 py-1.5 bg-[#FFB4A2] hover:bg-[#FFA28D] text-[#4E342E] rounded-full font-bold text-xs shadow-sm transition-all flex items-center gap-1.5 whitespace-nowrap">
            <i data-lucide="mail-search" class="w-3.5 h-3.5"></i>
            <span>ดึง OTP</span>
          </button>
          <button type="button" class="btn-delete-acc p-1.5 text-[#8D6E63] hover:text-rose-600 rounded-lg transition-colors" title="ลบบัญชีนี้">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </td>
    `;

    tr.querySelector('.btn-copy-email').addEventListener('click', () => {
      copyToClipboard(acc.email, `คัดลอกอีเมล ${acc.email} แล้ว`);
    });

    const toggleBtn = tr.querySelector('.btn-toggle-pass');
    const maskedSpan = tr.querySelector('.acc-pass-masked');
    const rawSpan = tr.querySelector('.acc-pass-raw');
    toggleBtn.addEventListener('click', () => {
      const isHidden = rawSpan.classList.contains('hidden');
      rawSpan.classList.toggle('hidden', !isHidden);
      maskedSpan.classList.toggle('hidden', isHidden);
      toggleBtn.innerHTML = isHidden
        ? `<i data-lucide="eye-off" class="w-3.5 h-3.5"></i>`
        : `<i data-lucide="eye" class="w-3.5 h-3.5"></i>`;
      if (window.lucide) lucide.createIcons();
    });

    tr.querySelector('.btn-copy-pass').addEventListener('click', () => {
      copyToClipboard(acc.password, `คัดลอกรหัสผ่านแล้ว`);
    });

    const copyLastOtpBtn = tr.querySelector('.btn-copy-last-otp');
    if (copyLastOtpBtn) {
      copyLastOtpBtn.addEventListener('click', () => {
        copyToClipboard(acc.lastOtp.code, `คัดลอกรหัส OTP "${acc.lastOtp.code}" แล้ว`);
      });
    }

    tr.querySelector('.btn-view-inbox').addEventListener('click', () => {
      openAccountInboxModal(acc);
    });

    tr.querySelector('.btn-fetch-otp').addEventListener('click', () => {
      openTargetedOtpModal(acc);
    });

    tr.querySelector('.btn-delete-acc').addEventListener('click', () => {
      if (confirm(`คุณต้องการลบบัญชี ${acc.email} ใช่หรือไม่?`)) {
        deleteAccount(acc.id);
      }
    });

    accountsTableBody.appendChild(tr);
  });

  if (window.lucide) lucide.createIcons();
}

function formatDurationBadge(duration, custom) {
  if (duration === '1_day') {
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#FFF8F3] text-[#5D4037] border border-[#FFD9CE]">1 วัน</span>`;
  }
  if (duration === '7_days') {
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#FFF0EB] text-[#E5989B] border border-[#FFB4A2]">7 วัน</span>`;
  }
  if (duration === '30_days' || !duration) {
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#FDFBF7] text-[#5D4037] border border-[#E8DCCF]">30 วัน</span>`;
  }
  const text = custom ? escapeHtml(custom) : 'อื่นๆ';
  return `<span class="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#FFFDF5] text-[#4E342E] border border-[#E8DCCF]">${text}</span>`;
}

// Create Account Submit
async function handleCreateAccount(e) {
  e.preventDefault();
  const email = inputEmailPrefix.value.trim();
  const password = inputAccountPassword.value.trim();
  const note = inputAccountNote.value.trim();
  const durationCustom = inputCustomDuration.value.trim();

  if (!email || !password) {
    showToast('กรุณากรอกอีเมล Outlook / Hotmail และรหัสผ่าน', 'error');
    return;
  }

  if (!email.includes('@')) {
    showToast('กรุณากรอกอีเมลเต็ม เช่น name@outlook.com หรือ name@hotmail.com', 'error');
    inputEmailPrefix.focus();
    return;
  }

  const selectedAppsArray = Array.from(createSelectedApps);
  if (selectedAppsArray.length === 0) {
    showToast('กรุณาเลือกอย่างน้อย 1 แอปพรีเมี่ยม', 'error');
    return;
  }

  try {
    const res = await fetch('/api/accounts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AUTH_TOKEN}`
      },
      body: JSON.stringify({
        email,
        emailPrefix: email,
        password,
        apps: selectedAppsArray,
        duration: createSelectedDuration,
        durationCustom,
        note,
        status: 'active'
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'เพิ่มบัญชีไม่สำเร็จ');
    }

    showToast(`เพิ่มบัญชี ${data.account.email} สำเร็จเรียบร้อย`, 'success');
    modalCreateAccount.classList.add('hidden');
    createAccountForm.reset();
    createSelectedApps = new Set(['Netflix']);
    createSelectedDuration = '1_day';
    renderMultiAppSelector();
    loadAccounts();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteAccount(id) {
  try {
    const res = await fetch(`/api/accounts/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${AUTH_TOKEN}` }
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'ลบบัญชีไม่สำเร็จ');

    showToast('ลบบัญชีเรียบร้อย', 'info');
    loadAccounts();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ==========================================
// TARGETED OTP FETCHING
// ==========================================

function openTargetedOtpModal(account) {
  activeTargetAccountId = account.id;
  targetEmailTitle.textContent = account.email;
  const appsList = Array.isArray(account.apps) ? account.apps.join(', ') : (account.app || 'ทั่วไป');
  const durLabel = account.duration === '1_day'
    ? '1 วัน'
    : account.duration === '7_days'
    ? '7 วัน'
    : account.duration === 'other'
    ? (account.durationCustom || 'อื่นๆ')
    : '30 วัน';
  targetAppTag.textContent = `แอป: ${appsList} | อายุแอค: ${durLabel}`;

  modalTargetedOtp.classList.remove('hidden');
  fetchTargetedOtp(account.id);
}

function closeTargetedOtpModal() {
  stopTargetAutoRefresh();
  chkTargetAutoRefresh.checked = false;
  activeTargetAccountId = null;
  modalTargetedOtp.classList.add('hidden');
}

async function fetchTargetedOtp(accountId) {
  targetOtpLoading.classList.remove('hidden');
  targetOtpResult.classList.add('hidden');
  targetOtpEmpty.classList.add('hidden');
  targetEmailDetails.classList.add('hidden');
  const linksSection = document.getElementById('targetLinksSection');
  if (linksSection) linksSection.classList.add('hidden');
  const fullEmailContainer = document.getElementById('targetFullEmailContainer');
  if (fullEmailContainer) fullEmailContainer.classList.add('hidden');
  const fullEmailBox = document.getElementById('targetFullEmailBox');
  if (fullEmailBox) fullEmailBox.classList.add('hidden');

  try {
    const res = await fetch(`/api/accounts/${accountId}/fetch-otp`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${AUTH_TOKEN}` }
    });

    const data = await res.json();
    targetOtpLoading.classList.add('hidden');

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'ไม่สามารถดึงข้อมูลจดหมายได้');
    }

    if (!data.hasEmail) {
      targetOtpEmpty.classList.remove('hidden');
      targetEmptyMessage.textContent = data.message || 'ยังไม่มีจดหมายส่งถึงเมลนี้';
      return;
    }

    const emailData = data.data;
    if (emailData.otp) {
      targetOtpValue.textContent = emailData.otp;
      targetOtpValue.className = "text-5xl font-black font-['JetBrains_Mono'] text-[#5D4037] tracking-wider select-all";
      btnCopyTargetOtp.classList.remove('hidden');
      targetCopyBtnText.textContent = `คัดลอกรหัส ${emailData.otp}`;
    } else {
      if (emailData.links && emailData.links.length > 0) {
        targetOtpValue.textContent = 'พบลิงก์ยืนยันในอีเมล';
        targetOtpValue.className = "text-xl font-bold font-['Prompt'] text-[#E5989B] select-all";
      } else {
        targetOtpValue.textContent = 'ไม่พบรหัส OTP';
        targetOtpValue.className = "text-2xl font-bold font-['Prompt'] text-[#8D6E63] select-all";
      }
      btnCopyTargetOtp.classList.add('hidden');
    }

    targetSubject.textContent = emailData.subject || '(ไม่มีหัวข้อ)';
    targetFrom.textContent = emailData.from || '(ไม่ทราบผู้ส่ง)';
    targetDate.textContent = formatThaiDateTime(emailData.date);

    targetOtpResult.classList.remove('hidden');
    targetEmailDetails.classList.remove('hidden');

    // Render Confirmation Links (เช่น Netflix ครัวเรือน)
    const linksList = document.getElementById('targetLinksList');
    if (linksSection && linksList) {
      linksList.innerHTML = '';
      if (Array.isArray(emailData.links) && emailData.links.length > 0) {
        linksSection.classList.remove('hidden');
        emailData.links.forEach((lk) => {
          const row = document.createElement('div');
          row.className = 'flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-2.5 bg-white rounded-xl border border-[#E8DCCF] shadow-xs';
          row.innerHTML = `
            <div class="flex-1 min-w-0 pr-1">
              <span class="block font-bold text-xs text-[#5D4037] truncate">${escapeHtml(lk.label)}</span>
              <span class="block text-[10px] text-[#8D6E63] font-mono truncate">${escapeHtml(lk.url)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <a href="${escapeHtml(lk.url)}" target="_blank" rel="noopener noreferrer"
                class="px-3 py-1.5 bg-[#E5989B] hover:bg-[#D48386] text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-xs transition-colors">
                <span>เปิดลิงก์ทันที</span>
                <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
              </a>
              <button type="button" class="btn-copy-link px-2.5 py-1.5 bg-[#FDFBF7] hover:bg-[#F5EBE1] border border-[#E8DCCF] text-[#5D4037] rounded-xl text-xs font-semibold" data-url="${escapeHtml(lk.url)}">
                คัดลอก
              </button>
            </div>
          `;
          linksList.appendChild(row);
        });

        linksList.querySelectorAll('.btn-copy-link').forEach(btn => {
          btn.addEventListener('click', (e) => {
            const urlToCopy = e.currentTarget.getAttribute('data-url');
            navigator.clipboard.writeText(urlToCopy);
            showToast('คัดลอกลิงก์เรียบร้อย', 'success');
          });
        });
      } else {
        linksSection.classList.add('hidden');
      }
    }

    // Render Full Email Preview
    const fullEmailContent = document.getElementById('targetFullEmailContent');
    if (fullEmailContainer && fullEmailContent) {
      if (emailData.bodyHtml || emailData.bodyText) {
        fullEmailContainer.classList.remove('hidden');
        fullEmailContent.innerHTML = emailData.bodyHtml || `<pre style="white-space: pre-wrap;">${escapeHtml(emailData.bodyText)}</pre>`;
      } else {
        fullEmailContainer.classList.add('hidden');
      }
    }

    if (window.lucide) lucide.createIcons();

    if (emailData.otp) {
      const idx = currentAccounts.findIndex(a => a.id === accountId);
      if (idx !== -1) {
        currentAccounts[idx].lastOtp = { code: emailData.otp, subject: emailData.subject };
        renderAccountsTable();
      }
    }

    showToast('ดึงข้อมูลจดหมายสำเร็จ', 'success');
  } catch (err) {
    targetOtpLoading.classList.add('hidden');
    targetOtpEmpty.classList.remove('hidden');
    targetEmptyMessage.textContent = `ข้อผิดพลาด: ${err.message}`;
    showToast(err.message, 'error');
  }
}

function startTargetAutoRefresh() {
  stopTargetAutoRefresh();
  targetAutoRefreshTimer = setInterval(() => {
    if (activeTargetAccountId) fetchTargetedOtp(activeTargetAccountId);
  }, 5000);
}

function stopTargetAutoRefresh() {
  if (targetAutoRefreshTimer) {
    clearInterval(targetAutoRefreshTimer);
    targetAutoRefreshTimer = null;
  }
}

// ==========================================
// CENTRAL GMAIL SETTINGS (IMAP + APP PASSWORD)
// ==========================================

async function loadGmailStatusBadge() {
  if (!heroGmailStatus) return;
  try {
    const res = await fetch('/api/settings', {
      headers: { 'Authorization': `Bearer ${AUTH_TOKEN}` }
    });
    const data = await res.json();
    if (data.success && data.settings) {
      const s = data.settings;
      if (s.catchAllEmail && s.hasCatchAllPassword) {
        heroGmailBadgeBtn.className = 'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0] text-xs font-bold transition-all shadow-sm';
        heroGmailStatus.innerHTML = `Gmail กลาง: <strong>${escapeHtml(s.catchAllEmail)}</strong>`;
        const dotEl = document.getElementById('heroGmailDot');
        if (dotEl) dotEl.className = 'w-2 h-2 rounded-full bg-emerald-500 inline-block';
      } else {
        heroGmailBadgeBtn.className = 'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-bold transition-all shadow-sm';
        heroGmailStatus.innerHTML = 'ยังไม่ได้ตั้งค่า Gmail กลาง — คลิกเพื่อตั้งค่า';
        const dotEl = document.getElementById('heroGmailDot');
        if (dotEl) dotEl.className = 'w-2 h-2 rounded-full bg-amber-500 inline-block';
      }
      if (window.lucide) lucide.createIcons();
    }
  } catch (e) {}
}

async function openDomainSettingsModal() {
  modalDomainSettings.classList.remove('hidden');
  if (imapTestStatus) imapTestStatus.classList.add('hidden');
  try {
    const res = await fetch('/api/settings', {
      headers: { 'Authorization': `Bearer ${AUTH_TOKEN}` }
    });
    const data = await res.json();
    if (data.success && data.settings) {
      const s = data.settings;
      setImapHost.value = s.imapHost || 'imap.gmail.com';
      setImapPort.value = s.imapPort || 993;
      setUseCatchAll.checked = s.useCatchAll !== undefined ? s.useCatchAll : true;
      catchAllInputs.classList.toggle('hidden', !setUseCatchAll.checked);
      setCatchAllEmail.value = s.catchAllEmail || '';
      setCatchAllPassword.value = '';
      if (savedPassHint) {
        savedPassHint.classList.toggle('hidden', !s.hasCatchAllPassword);
      }
    }
  } catch (e) {}
}

async function handleTestImap() {
  if (!imapTestStatus) return;
  imapTestStatus.classList.remove('hidden');
  imapTestStatus.className = 'p-2.5 rounded-xl text-[11px] font-semibold border bg-[#FDFBF7] border-[#E8DCCF] text-[#5D4037]';
  imapTestStatus.textContent = 'กำลังทดสอบเชื่อมต่อ Gmail...';
  btnTestImap.disabled = true;

  try {
    const res = await fetch('/api/settings/test-imap', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AUTH_TOKEN}`
      },
      body: JSON.stringify({
        imapHost: setImapHost.value.trim() || 'imap.gmail.com',
        imapPort: parseInt(setImapPort.value.trim(), 10) || 993,
        catchAllEmail: setCatchAllEmail.value.trim(),
        catchAllPassword: setCatchAllPassword.value.trim()
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'เชื่อมต่อไม่สำเร็จ');
    }
    imapTestStatus.className = 'p-2.5 rounded-xl text-[11px] font-semibold border bg-emerald-50 border-emerald-200 text-emerald-800';
    imapTestStatus.textContent = `✓ ${data.message}`;
    showToast('ทดสอบเชื่อมต่อ Gmail สำเร็จ!', 'success');
  } catch (err) {
    imapTestStatus.className = 'p-2.5 rounded-xl text-[11px] font-semibold border bg-rose-50 border-rose-200 text-rose-700';
    imapTestStatus.textContent = `✗ ${err.message}`;
    showToast(err.message, 'error');
  } finally {
    btnTestImap.disabled = false;
  }
}

async function handleSaveSettings(e) {
  e.preventDefault();
  const payload = {
    domain: 'outlook.com',
    imapHost: setImapHost.value.trim() || 'imap.gmail.com',
    imapPort: parseInt(setImapPort.value.trim(), 10) || 993,
    useCatchAll: setUseCatchAll.checked,
    catchAllEmail: setCatchAllEmail.value.trim(),
    catchAllPassword: setCatchAllPassword.value.trim()
  };

  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AUTH_TOKEN}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'บันทึกการตั้งค่าไม่สำเร็จ');

    showToast('บันทึกการตั้งค่า Gmail กลางเรียบร้อย', 'success');
    modalDomainSettings.classList.add('hidden');
    await loadGmailStatusBadge();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ==========================================
// UNIVERSAL TAB LOGIC
// ==========================================

async function fetchUniversalLatest() {
  const email = emailInput.value.trim();
  const password = passwordInput.value.trim();
  if (!email || !password) {
    showToast('กรุณากรอกอีเมลและรหัสผ่าน', 'error');
    return;
  }

  fetchIcon.classList.add('animate-spin');
  btnFetchLatest.disabled = true;

  try {
    const res = await fetch('/api/fetch-latest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        filterQuery: filterQuery.value.trim()
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'ไม่สามารถดึงข้อมูลได้');

    if (!data.hasEmail) {
      showToast(data.message || 'ไม่พบจดหมายล่าสุด', 'info');
      return;
    }

    const emailData = data.data;
    otpPlaceholder.classList.add('hidden');
    otpFoundBox.classList.remove('hidden');
    emailMetaSection.classList.remove('hidden');

    otpCode.textContent = emailData.otp || 'ไม่พบรหัส OTP';
    btnCopyOtp.classList.toggle('hidden', !emailData.otp);
    if (emailData.otp) copyBtnText.textContent = `คัดลอกรหัส ${emailData.otp}`;

    emailSubject.textContent = emailData.subject || '(ไม่มีหัวข้อ)';
    emailFrom.textContent = emailData.from || '(ไม่ทราบผู้ส่ง)';
    emailDate.textContent = formatThaiDateTime(emailData.date);

    showToast('ดึงจดหมายล่าสุดสำเร็จ', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    fetchIcon.classList.remove('animate-spin');
    btnFetchLatest.disabled = false;
  }
}

// Helpers
function copyToClipboard(text, successMessage = 'คัดลอกเรียบร้อย') {
  if (!text || text === '------' || text === 'ไม่พบรหัส OTP') return;
  navigator.clipboard.writeText(text).then(() => {
    showToast(successMessage, 'success');
  }).catch(() => {
    showToast('ไม่สามารถคัดลอกได้ โปรดคัดลอกด้วยตนเอง', 'error');
  });
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast px-4 py-2.5 rounded-2xl shadow-md text-xs font-bold flex items-center gap-2 border-2 pointer-events-auto ${
    type === 'success'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
      : type === 'error'
      ? 'bg-rose-50 text-rose-800 border-rose-300'
      : 'bg-white text-[#5D4037] border-[#E8DCCF]'
  }`;
  toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 0.2s ease-out';
    setTimeout(() => toast.remove(), 200);
  }, 2500);
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatThaiDateTime(dateInput) {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return String(dateInput);
  return `${date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })} เวลา ${date.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.`;
}

// ==========================================
// ACCOUNT INBOX VIEWER (Forwarded Emails)
// ==========================================

let activeInboxAccountId = null;
let activeInboxEmails = [];
let activeInboxSelectedIdx = 0;
let activeInboxViewMode = 'html';

// Instant client cache for opened account inboxes (0ms reopen + silent background sync)
const INBOX_CLIENT_FRESH_MS = 60 * 1000;
const inboxClientCache = new Map();
try {
  const rawCache = JSON.parse(sessionStorage.getItem('bunnieschi_inbox_cache') || '{}');
  Object.entries(rawCache).forEach(([k, v]) => {
    if (v && Array.isArray(v.emails)) inboxClientCache.set(k, v);
  });
} catch (e) {}

function persistInboxClientCache(accountId, entry) {
  inboxClientCache.set(accountId, entry);
  try {
    const obj = {};
    // Keep up to 10 most recent accounts to stay well within sessionStorage limits
    const entries = Array.from(inboxClientCache.entries()).sort((a, b) => b[1].cachedAt - a[1].cachedAt).slice(0, 10);
    for (const [k, v] of entries) obj[k] = v;
    sessionStorage.setItem('bunnieschi_inbox_cache', JSON.stringify(obj));
  } catch (e) {}
}

function formatAgoShort(ts) {
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'เมื่อสักครู่';
  if (diffSec < 60) return `${diffSec} วินาทีที่แล้ว`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} นาทีที่แล้ว`;
  return `${Math.round(diffMin / 60)} ชม. ที่แล้ว`;
}

const modalAccountInbox = document.getElementById('modalAccountInbox');
const btnCloseAccountInbox = document.getElementById('btnCloseAccountInbox');
const btnRefreshInbox = document.getElementById('btnRefreshInbox');
const btnInboxOpenGmailSettings = document.getElementById('btnInboxOpenGmailSettings');
const inboxAccountTitle = document.getElementById('inboxAccountTitle');
const inboxCountTag = document.getElementById('inboxCountTag');
const inboxLoading = document.getElementById('inboxLoading');
const inboxEmpty = document.getElementById('inboxEmpty');
const inboxEmptyMessage = document.getElementById('inboxEmptyMessage');
const inboxContent = document.getElementById('inboxContent');
const inboxListContainer = document.getElementById('inboxListContainer');
const inboxReadSubject = document.getElementById('inboxReadSubject');
const inboxReadFrom = document.getElementById('inboxReadFrom');
const inboxReadDate = document.getElementById('inboxReadDate');
const inboxReadFolder = document.getElementById('inboxReadFolder');
const inboxReadOtpBox = document.getElementById('inboxReadOtpBox');
const inboxReadOtpCode = document.getElementById('inboxReadOtpCode');
const btnInboxCopyOtp = document.getElementById('btnInboxCopyOtp');
const inboxReadLinksBox = document.getElementById('inboxReadLinksBox');
const inboxReadLinksList = document.getElementById('inboxReadLinksList');
const inboxReadIframe = document.getElementById('inboxReadIframe');
const inboxReadTextPre = document.getElementById('inboxReadTextPre');
const btnInboxViewHtml = document.getElementById('btnInboxViewHtml');
const btnInboxViewText = document.getElementById('btnInboxViewText');

if (btnCloseAccountInbox) {
  btnCloseAccountInbox.addEventListener('click', () => {
    modalAccountInbox.classList.add('hidden');
    activeInboxAccountId = null;
  });
}
if (modalAccountInbox) {
  modalAccountInbox.addEventListener('click', (e) => {
    if (e.target === modalAccountInbox) {
      modalAccountInbox.classList.add('hidden');
      activeInboxAccountId = null;
    }
  });
}
if (btnRefreshInbox) {
  btnRefreshInbox.addEventListener('click', () => {
    if (activeInboxAccountId) fetchAccountInbox(activeInboxAccountId, { forceRefresh: true });
  });
}
if (btnInboxOpenGmailSettings) {
  btnInboxOpenGmailSettings.addEventListener('click', () => {
    modalAccountInbox.classList.add('hidden');
    openDomainSettingsModal();
  });
}
if (btnInboxCopyOtp) {
  btnInboxCopyOtp.addEventListener('click', () => {
    copyToClipboard(inboxReadOtpCode.textContent.trim(), 'คัดลอกรหัส OTP เรียบร้อย');
  });
}
if (btnInboxViewHtml && btnInboxViewText) {
  btnInboxViewHtml.addEventListener('click', () => {
    activeInboxViewMode = 'html';
    btnInboxViewHtml.className = 'px-2 py-1 rounded-lg bg-[#FFB4A2] text-[#4E342E] font-bold';
    btnInboxViewText.className = 'px-2 py-1 rounded-lg text-[#5D4037] font-semibold';
    renderInboxBody();
  });
  btnInboxViewText.addEventListener('click', () => {
    activeInboxViewMode = 'text';
    btnInboxViewText.className = 'px-2 py-1 rounded-lg bg-[#FFB4A2] text-[#4E342E] font-bold';
    btnInboxViewHtml.className = 'px-2 py-1 rounded-lg text-[#5D4037] font-semibold';
    renderInboxBody();
  });
}

function applyInboxDataToUI(accountId, emails, metaText, showOpenGmailBtn = false, emptyMsg = '') {
  activeInboxEmails = Array.isArray(emails) ? emails : [];
  if (activeInboxEmails.length === 0) {
    inboxCountTag.textContent = metaText || 'พบ 0 ฉบับ';
    inboxEmptyMessage.textContent = emptyMsg || 'ยังไม่พบจดหมายที่ Forward มาจากบัญชีนี้';
    btnInboxOpenGmailSettings.classList.toggle('hidden', !showOpenGmailBtn);
    inboxContent.classList.add('hidden');
    inboxEmpty.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
    return;
  }

  inboxCountTag.textContent = metaText || `พบ ${activeInboxEmails.length} ฉบับล่าสุด (รวม INBOX และ Spam)`;
  inboxEmpty.classList.add('hidden');
  inboxContent.classList.remove('hidden');
  if (activeInboxSelectedIdx >= activeInboxEmails.length) activeInboxSelectedIdx = 0;
  renderInboxList();
  selectInboxEmail(activeInboxSelectedIdx);
  if (window.lucide) lucide.createIcons();

  const latest = activeInboxEmails[0];
  if (latest && (latest.otp || (latest.links && latest.links.length > 0))) {
    const idx = currentAccounts.findIndex(a => a.id === accountId);
    if (idx !== -1) {
      currentAccounts[idx].lastOtp = {
        code: latest.otp || '',
        links: latest.links || [],
        subject: latest.subject
      };
      renderAccountsTable();
    }
  }
}

function openAccountInboxModal(account) {
  activeInboxAccountId = account.id;
  activeInboxSelectedIdx = 0;
  inboxAccountTitle.textContent = account.email;
  modalAccountInbox.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();

  const cached = inboxClientCache.get(account.id);
  if (cached && Array.isArray(cached.emails) && cached.emails.length > 0) {
    // 0ms instant open from cache!
    inboxLoading.classList.add('hidden');
    applyInboxDataToUI(
      account.id,
      cached.emails,
      `พบ ${cached.emails.length} ฉบับล่าสุด • อัปเดต${formatAgoShort(cached.cachedAt)}`
    );
    // Only refresh quietly in background if older than 60s
    if ((Date.now() - cached.cachedAt) > INBOX_CLIENT_FRESH_MS) {
      fetchAccountInbox(account.id, { silent: true, forceRefresh: false });
    }
  } else {
    fetchAccountInbox(account.id, { silent: false, forceRefresh: false });
  }
}

async function fetchAccountInbox(accountId, { silent = false, forceRefresh = false } = {}) {
  if (!silent) {
    inboxLoading.classList.remove('hidden');
    inboxEmpty.classList.add('hidden');
    inboxContent.classList.add('hidden');
    inboxCountTag.textContent = 'กำลังดึงรายการจดหมายจาก Gmail กลาง...';
  } else {
    const cached = inboxClientCache.get(accountId);
    if (cached) {
      inboxCountTag.textContent = `พบ ${cached.emails.length} ฉบับ • กำลังเช็กเมลใหม่อัตโนมัติ...`;
    }
  }
  btnInboxOpenGmailSettings.classList.add('hidden');
  btnRefreshInbox.disabled = true;

  try {
    const res = await fetch(`/api/accounts/${accountId}/inbox`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AUTH_TOKEN}`
      },
      body: JSON.stringify({ forceRefresh })
    });
    const data = await res.json();
    if (!silent) inboxLoading.classList.add('hidden');

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'ไม่สามารถเปิดกล่องจดหมายได้');
    }

    const emails = Array.isArray(data.emails) ? data.emails : [];
    const cachedAt = data.cachedAt || Date.now();
    if (emails.length > 0 && !data.needsSetup) {
      persistInboxClientCache(accountId, { emails, cachedAt });
    }

    // If modal was switched to another account while loading, ignore stale UI update
    if (activeInboxAccountId !== accountId) return;

    applyInboxDataToUI(
      accountId,
      emails,
      emails.length > 0
        ? `พบ ${emails.length} ฉบับล่าสุด • อัปเดต${formatAgoShort(cachedAt)}`
        : 'พบ 0 ฉบับ',
      Boolean(data.needsSetup),
      data.message || 'ยังไม่พบจดหมายที่ Forward มาจากบัญชีนี้'
    );
  } catch (err) {
    if (!silent) {
      inboxLoading.classList.add('hidden');
      inboxCountTag.textContent = 'เกิดข้อผิดพลาด';
      inboxEmptyMessage.textContent = err.message;
      inboxEmpty.classList.remove('hidden');
    }
    showToast(err.message, 'error');
  } finally {
    btnRefreshInbox.disabled = false;
  }
}

function renderInboxList() {
  inboxListContainer.innerHTML = '';
  activeInboxEmails.forEach((mail, idx) => {
    const isSelected = idx === activeInboxSelectedIdx;
    const isSpam = /spam|junk|ขยะ/i.test(mail.folder || '');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full text-left p-3 border-b border-[#E8DCCF] transition-colors space-y-1 ${
      isSelected ? 'bg-[#FFF8F3] border-l-4 border-l-[#FFB4A2]' : 'bg-white hover:bg-[#FDFBF7]'
    }`;

    const badges = [];
    if (isSpam) badges.push(`<span class="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[9px] font-bold">Spam</span>`);
    if (mail.otp) badges.push(`<span class="px-1.5 py-0.5 rounded bg-[#FFF8F3] border border-[#FFD9CE] text-[#5D4037] font-mono text-[9px] font-bold">OTP: ${escapeHtml(mail.otp)}</span>`);
    else if (Array.isArray(mail.links) && mail.links.length > 0) badges.push(`<span class="px-1.5 py-0.5 rounded bg-[#FFF0EB] border border-[#FFB4A2] text-[#E5989B] text-[9px] font-bold">มีลิงก์</span>`);

    btn.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <span class="font-bold text-xs text-[#5D4037] line-clamp-2 leading-snug">${escapeHtml(mail.subject || '(ไม่มีหัวข้อ)')}</span>
      </div>
      <div class="text-[10px] text-[#8D6E63] truncate font-mono">${escapeHtml(mail.from || '')}</div>
      <div class="flex flex-wrap items-center justify-between gap-1 pt-0.5">
        <span class="text-[10px] text-[#E5989B]">${formatThaiDateTime(mail.date)}</span>
        <div class="flex flex-wrap gap-1">${badges.join('')}</div>
      </div>
    `;
    btn.addEventListener('click', () => selectInboxEmail(idx));
    inboxListContainer.appendChild(btn);
  });
}

function selectInboxEmail(idx) {
  const mail = activeInboxEmails[idx];
  if (!mail) return;
  activeInboxSelectedIdx = idx;
  renderInboxList();

  inboxReadSubject.textContent = mail.subject || '(ไม่มีหัวข้อ)';
  inboxReadFrom.textContent = mail.from || '(ไม่ทราบผู้ส่ง)';
  inboxReadDate.textContent = formatThaiDateTime(mail.date);
  inboxReadFolder.textContent = /spam|junk|ขยะ/i.test(mail.folder || '') ? 'Spam' : (mail.folder || 'INBOX');

  if (mail.otp) {
    inboxReadOtpCode.textContent = mail.otp;
    inboxReadOtpBox.classList.remove('hidden');
  } else {
    inboxReadOtpBox.classList.add('hidden');
  }

  if (Array.isArray(mail.links) && mail.links.length > 0) {
    inboxReadLinksList.innerHTML = '';
    mail.links.forEach(lk => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-2 p-2 bg-white rounded-lg border border-[#E8DCCF]';
      row.innerHTML = `
        <div class="min-w-0 flex-1">
          <span class="block text-[11px] font-bold text-[#5D4037] truncate">${escapeHtml(lk.label)}</span>
          <span class="block text-[10px] text-[#8D6E63] font-mono truncate">${escapeHtml(lk.url)}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <a href="${escapeHtml(lk.url)}" target="_blank" rel="noopener noreferrer"
            class="px-2.5 py-1 bg-[#E5989B] hover:bg-[#D48386] text-white rounded-lg text-[10px] font-bold">
            เปิดลิงก์
          </a>
          <button type="button" class="btn-inbox-copy-link px-2 py-1 bg-[#FDFBF7] hover:bg-[#F5EBE1] border border-[#E8DCCF] text-[#5D4037] rounded-lg text-[10px] font-semibold" data-url="${escapeHtml(lk.url)}">
            คัดลอก
          </button>
        </div>
      `;
      row.querySelector('.btn-inbox-copy-link').addEventListener('click', (e) => {
        copyToClipboard(e.currentTarget.getAttribute('data-url'), 'คัดลอกลิงก์เรียบร้อย');
      });
      inboxReadLinksList.appendChild(row);
    });
    inboxReadLinksBox.classList.remove('hidden');
  } else {
    inboxReadLinksBox.classList.add('hidden');
  }

  renderInboxBody();
  if (window.lucide) lucide.createIcons();
}

function renderInboxBody() {
  const mail = activeInboxEmails[activeInboxSelectedIdx];
  if (!mail) return;

  if (activeInboxViewMode === 'text') {
    inboxReadIframe.classList.add('hidden');
    inboxReadTextPre.classList.remove('hidden');
    inboxReadTextPre.textContent = mail.bodyText || '(ไม่มีข้อความล้วน)';
  } else {
    inboxReadTextPre.classList.add('hidden');
    inboxReadIframe.classList.remove('hidden');
    const rawHtml = mail.bodyHtml || `<pre style="white-space:pre-wrap;font-family:sans-serif;">${escapeHtml(mail.bodyText || '')}</pre>`;
    const wrappedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"><style>body{font-family:Prompt,Arial,sans-serif;font-size:13px;color:#333;padding:12px;margin:0;word-wrap:break-word;background:#fff;}img{max-width:100%;height:auto;}a{color:#D48386;}</style></head><body>${rawHtml}</body></html>`;
    inboxReadIframe.srcdoc = wrappedHtml;
  }
}

// ==========================================
// SHOP SETTINGS MODAL (Banner / Avatar / Text)
// ==========================================

let draftShopAvatar = '';
let draftShopBanner = '';
let draftBannerPreset = 'bakery';

const modalShopSettings = document.getElementById('modalShopSettings');
const btnOpenShopSettings = document.getElementById('btnOpenShopSettings');
const btnMemoOpenShopSettings = document.getElementById('btnMemoOpenShopSettings');
const btnHeroEditBanner = document.getElementById('btnHeroEditBanner');
const btnCloseShopSettings = document.getElementById('btnCloseShopSettings');
const shopSettingsForm = document.getElementById('shopSettingsForm');
const inputShopSetName = document.getElementById('inputShopSetName');
const inputShopSetBadge = document.getElementById('inputShopSetBadge');
const inputShopSetSubtitle = document.getElementById('inputShopSetSubtitle');
const inputShopSetNotice = document.getElementById('inputShopSetNotice');
const inputShopBannerFile = document.getElementById('inputShopBannerFile');
const btnRemoveBannerImg = document.getElementById('btnRemoveBannerImg');
const inputShopAvatarFile = document.getElementById('inputShopAvatarFile');
const btnRemoveAvatarImg = document.getElementById('btnRemoveAvatarImg');
const shopSetBannerPreview = document.getElementById('shopSetBannerPreview');
const shopSetBannerPreviewImg = document.getElementById('shopSetBannerPreviewImg');
const shopSetAvatarPreviewImg = document.getElementById('shopSetAvatarPreviewImg');
const shopSetAvatarFallback = document.getElementById('shopSetAvatarFallback');
const shopSetNamePreview = document.getElementById('shopSetNamePreview');
const shopSetBadgePreview = document.getElementById('shopSetBadgePreview');
const shopSetSubtitlePreview = document.getElementById('shopSetSubtitlePreview');
const btnSaveShopSettings = document.getElementById('btnSaveShopSettings');

function resizeImageFile(file, maxWidth, maxHeight, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) { h = Math.round((h * maxWidth) / w); w = maxWidth; }
        if (h > maxHeight) { w = Math.round((w * maxHeight) / h); h = maxHeight; }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function updateShopSettingsPreview() {
  if (shopSetBannerPreview) {
    shopSetBannerPreview.style.background = BANNER_PRESETS[draftBannerPreset] || BANNER_PRESETS.bakery;
  }
  if (shopSetBannerPreviewImg) {
    if (draftShopBanner) {
      shopSetBannerPreviewImg.src = draftShopBanner;
      shopSetBannerPreviewImg.classList.remove('hidden');
    } else {
      shopSetBannerPreviewImg.src = '';
      shopSetBannerPreviewImg.classList.add('hidden');
    }
  }
  if (shopSetAvatarPreviewImg && shopSetAvatarFallback) {
    if (draftShopAvatar) {
      shopSetAvatarPreviewImg.src = draftShopAvatar;
      shopSetAvatarPreviewImg.classList.remove('hidden');
      shopSetAvatarFallback.classList.add('hidden');
    } else {
      shopSetAvatarPreviewImg.src = '';
      shopSetAvatarPreviewImg.classList.add('hidden');
      shopSetAvatarFallback.classList.remove('hidden');
    }
  }
  if (shopSetNamePreview) shopSetNamePreview.textContent = inputShopSetName.value.trim() || 'Bunnieschi Shop';
  if (shopSetBadgePreview) {
    const b = inputShopSetBadge.value.trim();
    shopSetBadgePreview.textContent = b;
    shopSetBadgePreview.classList.toggle('hidden', !b);
  }
  if (shopSetSubtitlePreview) shopSetSubtitlePreview.textContent = inputShopSetSubtitle.value.trim() || DEFAULT_SUBTITLE;

  document.querySelectorAll('.btn-banner-preset').forEach(btn => {
    const active = !draftShopBanner && btn.getAttribute('data-preset') === draftBannerPreset;
    btn.className = active
      ? 'btn-banner-preset h-10 rounded-xl border-2 border-[#FFB4A2] ring-2 ring-[#FFB4A2]/40'
      : 'btn-banner-preset h-10 rounded-xl border border-[#E8DCCF] opacity-85 hover:opacity-100';
  });
}

function openShopSettingsModal() {
  if (!modalShopSettings) return;
  const s = currentShop || {};
  draftShopAvatar = s.avatar || '';
  draftShopBanner = s.banner || '';
  draftBannerPreset = s.bannerPreset || 'bakery';
  inputShopSetName.value = s.shopName || '';
  inputShopSetBadge.value = s.badge !== undefined && s.badge !== null ? s.badge : 'メール管理';
  inputShopSetSubtitle.value = s.subtitle || '';
  inputShopSetNotice.value = s.notice || '';
  updateShopSettingsPreview();
  modalShopSettings.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

[btnOpenShopSettings, btnMemoOpenShopSettings, btnHeroEditBanner].forEach(el => {
  if (el) el.addEventListener('click', openShopSettingsModal);
});
if (btnCloseShopSettings) {
  btnCloseShopSettings.addEventListener('click', () => modalShopSettings.classList.add('hidden'));
}
if (modalShopSettings) {
  modalShopSettings.addEventListener('click', (e) => {
    if (e.target === modalShopSettings) modalShopSettings.classList.add('hidden');
  });
}

[inputShopSetName, inputShopSetBadge, inputShopSetSubtitle, inputShopSetNotice].forEach(inp => {
  if (inp) inp.addEventListener('input', updateShopSettingsPreview);
});

document.querySelectorAll('.btn-banner-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    draftBannerPreset = btn.getAttribute('data-preset') || 'bakery';
    draftShopBanner = '';
    updateShopSettingsPreview();
  });
});

if (inputShopBannerFile) {
  inputShopBannerFile.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      draftShopBanner = await resizeImageFile(file, 1200, 420, 0.78);
      updateShopSettingsPreview();
    } catch (err) {
      showToast('ไม่สามารถอ่านรูปพื้นหลังได้', 'error');
    }
    e.target.value = '';
  });
}
if (btnRemoveBannerImg) {
  btnRemoveBannerImg.addEventListener('click', () => {
    draftShopBanner = '';
    updateShopSettingsPreview();
  });
}
if (inputShopAvatarFile) {
  inputShopAvatarFile.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      draftShopAvatar = await resizeImageFile(file, 256, 256, 0.85);
      updateShopSettingsPreview();
    } catch (err) {
      showToast('ไม่สามารถอ่านรูปโปรไฟล์ได้', 'error');
    }
    e.target.value = '';
  });
}
if (btnRemoveAvatarImg) {
  btnRemoveAvatarImg.addEventListener('click', () => {
    draftShopAvatar = '';
    updateShopSettingsPreview();
  });
}

if (shopSettingsForm) {
  shopSettingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const shopName = inputShopSetName.value.trim();
    if (!shopName) {
      showToast('กรุณากรอกชื่อร้าน', 'error');
      return;
    }

    btnSaveShopSettings.disabled = true;
    try {
      const res = await fetch('/api/shop/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${AUTH_TOKEN}`
        },
        body: JSON.stringify({
          shopName,
          badge: inputShopSetBadge.value.trim(),
          subtitle: inputShopSetSubtitle.value.trim(),
          notice: inputShopSetNotice.value.trim(),
          avatar: draftShopAvatar,
          banner: draftShopBanner,
          bannerPreset: draftBannerPreset
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'บันทึกไม่สำเร็จ');

      currentShop = {
        ...(currentShop || {}),
        shopName,
        badge: inputShopSetBadge.value.trim(),
        subtitle: inputShopSetSubtitle.value.trim(),
        notice: inputShopSetNotice.value.trim(),
        avatar: draftShopAvatar,
        banner: data.needsBannerSql ? (currentShop && currentShop.banner ? currentShop.banner : '') : draftShopBanner,
        bannerPreset: draftBannerPreset
      };
      applyShopBranding(currentShop);
      modalShopSettings.classList.add('hidden');
      showToast(data.message || 'บันทึกการแต่งหน้าร้านเรียบร้อยแล้ว', data.needsBannerSql ? 'info' : 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btnSaveShopSettings.disabled = false;
    }
  });
}

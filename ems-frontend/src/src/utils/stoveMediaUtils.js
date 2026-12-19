/**
 * Utility functions for Stove Media, Assets, Direct Downloads, and WhatsApp Customer Sharing.
 */

// Production API Base
const PROD_API_BASE = 'https://api.thesmgroups.com/api';

export const getApiBase = () => {
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:5001/api';
    }
  }
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.replace(/\/+$/, '');
  }
  return PROD_API_BASE;
};

/**
 * Resolve static asset or media stream URL with optional download flag
 */
export const getStoveAssetUrl = (relativeUrl, isDownload = false) => {
  if (!relativeUrl) return '';
  if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://')) {
    if (isDownload) {
      return relativeUrl.includes('?') ? `${relativeUrl}&download=true` : `${relativeUrl}?download=true`;
    }
    return relativeUrl;
  }

  const baseApi = getApiBase();

  // 1. Dedicated Master Catalogue endpoints
  if (relativeUrl.includes('/catalogue')) {
    const cleanPath = relativeUrl.replace(/^\/?api/, '').replace(/^\/+/, '/');
    const param = isDownload && !cleanPath.includes('download') ? (cleanPath.includes('?') ? '&download=true' : '?download=true') : '';
    return `${baseApi}${cleanPath}${param}`;
  }

  // 2. Direct streaming endpoints
  if (relativeUrl.includes('/stoves/media/')) {
    const cleanPath = relativeUrl.replace(/^\/?api/, '').replace(/^\/+/, '/');
    const param = isDownload && !cleanPath.includes('download') ? (cleanPath.includes('?') ? '&download=true' : '?download=true') : '';
    return `${baseApi}${cleanPath}${param}`;
  }

  const filename = relativeUrl.split('/').pop();
  const isVideo = relativeUrl.includes('/videos/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(relativeUrl);
  const endpoint = isVideo ? 'video' : 'image';
  const downloadParam = isDownload ? '?download=true' : '';

  return `${baseApi}/stoves/media/${endpoint}/${filename}${downloadParam}`;
};

/**
 * Resolve lead bill / invoice attachment URL
 */
export const getLeadBillUrl = (relativeUrl) => {
  if (!relativeUrl) return '';
  if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://')) return relativeUrl;
  const baseApi = getApiBase();
  const serverRoot = baseApi.replace(/\/api\/?$/, '');
  const cleanPath = relativeUrl.startsWith('/') ? relativeUrl : `/${relativeUrl}`;
  return `${serverRoot}${cleanPath}`;
};

/**
 * Resolve lead payment confirmation proof screenshot/document URL
 */
export const getLeadPaymentProofUrl = (relativeUrl) => {
  if (!relativeUrl) return '';
  if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://')) return relativeUrl;
  const baseApi = getApiBase();
  const serverRoot = baseApi.replace(/\/api\/?$/, '');
  const cleanPath = relativeUrl.startsWith('/') ? relativeUrl : `/${relativeUrl}`;
  return `${serverRoot}${cleanPath}`;
};

/**
 * Trigger instantaneous browser download for an image, video, or PDF directly without opening any new tab
 */
export const triggerMediaDownload = async (url, customFilename = 'stove-media') => {
  try {
    const downloadUrl = getStoveAssetUrl(url, true);
    
    // Determine proper filename with extension
    const cleanUrl = url.split('?')[0];
    const urlFilename = cleanUrl.split('/').pop() || '';
    const ext = urlFilename.includes('.') ? urlFilename.split('.').pop() : 'webp';
    const finalFilename = customFilename.includes('.') ? customFilename : `${customFilename}.${ext}`;

    // 1. Primary Method: Fetch as Blob for 100% direct browser download (Zero new tabs)
    try {
      const response = await fetch(downloadUrl, { mode: 'cors' });
      if (response.ok) {
        const blob = await response.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.style.display = 'none';
        link.href = blobUrl;
        link.download = finalFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
        return;
      }
    } catch (fetchErr) {
      console.warn('Direct blob fetch failed, falling back to direct anchor download:', fetchErr);
    }

    // 2. Fallback: Direct Anchor with download attribute (WITHOUT target="_blank")
    const link = document.createElement('a');
    link.style.display = 'none';
    link.href = downloadUrl;
    link.download = finalFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (err) {
    console.error('Download error:', err);
  }
};

/**
 * Copy a stove photo directly to system clipboard so it can be pasted (Ctrl+V) directly into WhatsApp Web
 */
export const copyImageToClipboard = async (imageUrl) => {
  if (!imageUrl || typeof window === 'undefined' || !navigator.clipboard) return false;
  try {
    const fullUrl = getStoveAssetUrl(imageUrl);
    if (typeof ClipboardItem === 'undefined') return false;

    // Use Blob Promise pattern so user activation is preserved in Chromium (Chrome/Brave/Edge)
    const blobPromise = (async () => {
      const res = await fetch(fullUrl, { mode: 'cors' });
      const rawBlob = await res.blob();
      if (rawBlob.type === 'image/png') return rawBlob;

      return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const blobUrl = URL.createObjectURL(rawBlob);
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(blobUrl);
            canvas.toBlob((pngBlob) => {
              if (pngBlob) resolve(pngBlob);
              else reject(new Error('Canvas conversion to PNG failed'));
            }, 'image/png');
          } catch (e) {
            URL.revokeObjectURL(blobUrl);
            reject(e);
          }
        };
        img.onerror = (e) => {
          URL.revokeObjectURL(blobUrl);
          reject(e);
        };
        img.src = blobUrl;
      });
    })();

    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': blobPromise })
    ]);
    return true;
  } catch (err) {
    console.warn('copyImageToClipboard error:', err);
    return false;
  }
};

/**
 * Generate WhatsApp message URL for an entire stove product.
 * By placing the high-res photo link at the top, WhatsApp automatically generates the photo preview card!
 */
export const generateStoveWhatsAppUrl = ({
  stove,
  customerPhone = '',
  customerName = '',
  includeImageUrl = true
}) => {
  if (!stove) return '';

  let cleanPhone = (customerPhone || '').replace(/[^0-9]/g, '');
  if (cleanPhone.length === 10) cleanPhone = '91' + cleanPhone;
  else if (cleanPhone.length === 11 && cleanPhone.startsWith('0')) cleanPhone = '91' + cleanPhone.slice(1);

  const primaryImg = stove?.images?.[0]?.url;
  let msg = '';

  // 1. Direct high-res photo link at top so WhatsApp automatically generates the photo card preview!
  if (includeImageUrl && primaryImg) {
    const fullImgUrl = getStoveAssetUrl(primaryImg);
    msg += `${fullImgUrl}\n\n`;
  }

  msg += `🔥 *THE SM GROUPS - STOVE PRODUCT DETAILS* 🔥\n\n`;

  if (customerName) {
    msg += `Hello *${customerName}*,\nThank you for reaching out to us!\n\n`;
  }

  msg += `📌 *Model:* ${stove.name || stove.shortName}\n`;
  if (stove.modelCode) msg += `🏷️ *Model Code:* ${stove.modelCode}\n`;
  if (stove.price) msg += `💰 *Official Price:* ${stove.formattedPrice || `₹${stove.price.toLocaleString('en-IN')}`}\n`;
  if (stove.category) msg += `📦 *Category:* ${stove.category}\n`;
  if (stove.description) msg += `\n📝 *Key Specifications:*\n${stove.description}\n`;

  msg += `\n🚚 *Doorstep express delivery available across India.*\n`;
  msg += `🌐 *Website:* https://sritechengg.in/`;

  const encoded = encodeURIComponent(msg);
  const isMobile = typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent || '');

  return cleanPhone
    ? (isMobile 
        ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encoded}` 
        : `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encoded}`)
    : (isMobile 
        ? `https://api.whatsapp.com/send?text=${encoded}` 
        : `https://web.whatsapp.com/send?text=${encoded}`);
};

/**
 * Generate WhatsApp message URL for a single photo or video
 */
export const generateSingleMediaWhatsAppUrl = ({
  mediaUrl,
  mediaType = 'image', // 'image' | 'video'
  stove,
  customerPhone = '',
  customerName = '',
  includeMediaUrl = true
}) => {
  let cleanPhone = (customerPhone || '').replace(/[^0-9]/g, '');
  if (cleanPhone.length === 10) cleanPhone = '91' + cleanPhone;
  else if (cleanPhone.length === 11 && cleanPhone.startsWith('0')) cleanPhone = '91' + cleanPhone.slice(1);

  const fullUrl = getStoveAssetUrl(mediaUrl);
  let msg = '';

  // Put image/video link at top so WhatsApp automatically generates the photo/video card preview!
  if (includeMediaUrl && fullUrl) {
    msg += `${fullUrl}\n\n`;
  }

  msg += `🔥 *THE SM GROUPS* 🔥\n\n`;

  if (customerName) {
    msg += `Hello *${customerName}*,\n`;
  }

  if (stove) {
    msg += `📌 *Model:* ${stove.name || stove.shortName}\n`;
    if (stove.formattedPrice || stove.price) {
      msg += `💰 *Price:* ${stove.formattedPrice || `₹${stove.price.toLocaleString('en-IN')}`}\n`;
    }
  }

  if (mediaType === 'video') {
    msg += `\n🎥 *Working Demo Video attached above.*\n`;
  } else {
    msg += `\n📸 *High-Resolution Stove Photo attached above.*\n`;
  }

  msg += `\n🌐 *Website:* https://sritechengg.in/`;

  const encoded = encodeURIComponent(msg);
  const isMobile = typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent || '');

  return cleanPhone
    ? (isMobile 
        ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encoded}` 
        : `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encoded}`)
    : (isMobile 
        ? `https://api.whatsapp.com/send?text=${encoded}` 
        : `https://web.whatsapp.com/send?text=${encoded}`);
};

/**
 * Unified WhatsApp Sender:
 * Automatically opens WhatsApp Web directly in a new browser tab with customer phone & prefilled text.
 * No OS share dialog or intermediate prompts.
 */
export const shareStoveToWhatsApp = async ({
  stove,
  customerPhone = '',
  customerName = '',
  onStatus = null
}) => {
  if (!stove) return;

  const primaryImg = stove?.images?.[0]?.url;

  // Copy photo to clipboard so user can press Ctrl+V in WhatsApp Web if desired
  if (primaryImg) {
    try {
      copyImageToClipboard(primaryImg);
    } catch (e) {
      // ignore
    }
  }

  const url = generateStoveWhatsAppUrl({
    stove,
    customerPhone,
    customerName,
    includeImageUrl: true
  });

  if (url) {
    window.open(url, '_blank');
  }

  if (onStatus) {
    onStatus('Opening WhatsApp Web!');
  }
};

/**
 * Send a single image or video directly to customer WhatsApp
 */
export const shareSingleMediaToWhatsApp = async ({
  mediaUrl,
  mediaType = 'image',
  stove,
  customerPhone = '',
  customerName = '',
  onStatus = null
}) => {
  if (mediaType === 'image' && mediaUrl) {
    try {
      copyImageToClipboard(mediaUrl);
    } catch (e) {
      // ignore
    }
  }

  const url = generateSingleMediaWhatsAppUrl({
    mediaUrl,
    mediaType,
    stove,
    customerPhone,
    customerName,
    includeMediaUrl: true
  });

  if (url) {
    window.open(url, '_blank');
  }

  if (onStatus) {
    onStatus('Opening WhatsApp Web!');
  }
};



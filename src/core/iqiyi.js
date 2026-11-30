/**
 * 爱奇艺渠道适配：横屏锁定 + 激励广告。
 * 只在 --ad=iqiyi 构建里保留本文件；其他构建由 build.mjs 覆盖成同接口 stub。
 */
export const IS_IQIYI = true;

const AD_MODULE = 'Ad';
const AD_METHOD = 'showRewardAdByH5Game';
const CALLBACK_TIMEOUT = 10000;

function hasBridge() {
  return typeof window !== 'undefined'
    && typeof window.iqiyi === 'object'
    && typeof window.iqiyi.nativeCallback === 'function';
}

function isMainFrame() {
  return typeof window === 'undefined' || window.self === window.top;
}

function failureText(code, message) {
  if (code === 1002) return '广告未完整观看，暂不能继续';
  if (code === 1003) return '广告加载失败，请稍后再试';
  if (code === 'timeout') return '广告响应超时，请稍后再试';
  if (code === 'busy') return '广告请求处理中，请稍后再点';
  return message || '广告暂时不可用，请稍后再试';
}

/** 真机排查用：记录最近一次横屏调用的结果 */
function markOrientation(status, extra) {
  try {
    window.__IQ_ORIENTATION__ = { status, ...(extra || {}) };
  } catch { /* noop */ }
}

/**
 * 固定横屏：一次性调用，失败只警告，接口不存在就保持当前方向继续。
 * 屏幕方向能力没有主 Frame 限制，不能套用广告的主 Frame 判断。
 */
export function lockLandscape() {
  if (!hasBridge()) {
    markOrientation('no-bridge');
    return;
  }
  markOrientation('calling');
  try {
    window.iqiyi.nativeCallback(
      'Device',
      'setScreenOrientation',
      { orientation: 'landscape' },
      (data, error) => {
        if (error != null) {
          markOrientation('error', { message: String(error) });
          console.warn('[iqiyi] setScreenOrientation:', error);
          return;
        }
        markOrientation('ok', { orientation: data && data.orientation });
      }
    );
  } catch (err) {
    markOrientation('exception', { message: String(err && err.message ? err.message : err) });
    console.warn('[iqiyi] setScreenOrientation:', err);
  }
}

let pending = false;

/**
 * 看完激励广告才放行。只认第一个回调参数的 data.code === 1001；
 * 每次调用只回调一次，不并发、不重试、不读 error 参数。
 * @returns {Promise<{ok: boolean, code: *, message: string, text: string}>}
 */
export function requestRewardAd() {
  if (pending) {
    return Promise.resolve({ ok: false, code: 'busy', message: '', text: failureText('busy') });
  }
  if (!hasBridge() || !isMainFrame()) {
    return Promise.resolve({ ok: true, code: 'no-bridge', message: '', text: '' });
  }

  pending = true;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (code, message) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pending = false;
      const ok = code === 1001;
      resolve({ ok, code, message: message || '', text: ok ? '' : failureText(code, message) });
    };

    const timer = setTimeout(() => finish('timeout', ''), CALLBACK_TIMEOUT);
    try {
      window.iqiyi.nativeCallback(AD_MODULE, AD_METHOD, {}, (data) => {
        finish(data && data.code, data && data.message);
      });
    } catch (err) {
      finish('exception', String(err && err.message ? err.message : err));
    }
  });
}

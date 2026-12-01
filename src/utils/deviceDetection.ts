export type DeviceCategory = 'mobile' | 'tablet' | 'desktop';

export interface DeviceDetectionInput {
  width: number;
  hasTouch: boolean;
  coarsePointer: boolean;
  userAgent?: string;
}

export interface DeviceInfo {
  category: DeviceCategory;
  isTouchPrimary: boolean;
  labelFa: string;
}

export function detectDeviceCategory(input: DeviceDetectionInput): DeviceInfo {
  const ua = (input.userAgent || '').toLowerCase();
  const isMobileUa = /iphone|ipod|android.*mobile|windows phone|blackberry/.test(ua);
  const isTabletUa = /ipad|android(?!.*mobile)|tablet/.test(ua);

  if (input.width < 768 || (isMobileUa && (input.hasTouch || input.coarsePointer))) {
    return {
      category: 'mobile',
      isTouchPrimary: true,
      labelFa: 'موبایل (صفحه لمسی)',
    };
  }

  if (
    isTabletUa ||
    (input.width < 1100 && (input.hasTouch || input.coarsePointer))
  ) {
    return {
      category: 'tablet',
      isTouchPrimary: true,
      labelFa: 'تبلت (لمسی / کیبورد)',
    };
  }

  return {
    category: 'desktop',
    isTouchPrimary: false,
    labelFa: 'دسکتاپ / لپ‌تاپ (ماوس و کیبورد)',
  };
}

export function getBrowserDeviceInfo(): DeviceInfo {
  if (typeof window === 'undefined') {
    return {
      category: 'desktop',
      isTouchPrimary: false,
      labelFa: 'دسکتاپ / لپ‌تاپ (ماوس و کیبورد)',
    };
  }
  const hasTouch =
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  const coarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return detectDeviceCategory({
    width: window.innerWidth || 1280,
    hasTouch,
    coarsePointer,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  });
}

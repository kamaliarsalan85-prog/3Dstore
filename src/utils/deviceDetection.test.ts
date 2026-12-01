import test from 'node:test';
import assert from 'node:assert/strict';
import { detectDeviceCategory } from './deviceDetection';

test('detectDeviceCategory identifies desktop mouse/keyboard environment', () => {
  const info = detectDeviceCategory({
    width: 1440,
    hasTouch: false,
    coarsePointer: false,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  });
  assert.equal(info.category, 'desktop');
  assert.equal(info.isTouchPrimary, false);
});

test('detectDeviceCategory identifies mobile touch viewport', () => {
  const info = detectDeviceCategory({
    width: 390,
    hasTouch: true,
    coarsePointer: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
  });
  assert.equal(info.category, 'mobile');
  assert.equal(info.isTouchPrimary, true);
});

test('detectDeviceCategory identifies tablet touch viewport', () => {
  const info = detectDeviceCategory({
    width: 820,
    hasTouch: true,
    coarsePointer: true,
    userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)',
  });
  assert.equal(info.category, 'tablet');
  assert.equal(info.isTouchPrimary, true);
});

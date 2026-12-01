import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatToman,
  isValidIranianMobile,
  normalizePersianText,
  toJalaliDate,
  toPersianDigits,
} from './persian';

test('normalizePersianText unifies Arabic characters, diacritics, and half-spaces', () => {
  assert.equal(normalizePersianText('كت و شلوار مردانه'), 'کت و شلوار مردانه');
  assert.equal(normalizePersianText('پالتو\u200Cی پشمي'), 'پالتو ی پشمی');
  assert.equal(normalizePersianText('کد ۱۲۳'), 'کد 123');
});

test('formatToman formats integer amounts in Persian numerals', () => {
  assert.equal(formatToman(4850000), '۴,۸۵۰,۰۰۰ تومان');
  assert.equal(toPersianDigits(2026), '۲۰۲۶');
});

test('isValidIranianMobile normalizes +98 and 09 formats', () => {
  assert.deepEqual(isValidIranianMobile('+98 912 345 6789'), {
    valid: true,
    normalized: '09123456789',
  });
  assert.deepEqual(isValidIranianMobile('09123456789'), {
    valid: true,
    normalized: '09123456789',
  });
  assert.equal(isValidIranianMobile('08123456789').valid, false);
});

test('toJalaliDate converts Gregorian dates accurately to Jalali', () => {
  const jalali = toJalaliDate('2026-03-21T12:00:00Z');
  assert.match(jalali, /فروردین ۱۴۰۵/);
});

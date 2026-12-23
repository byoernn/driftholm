/**
 * M9 Stufe 1 – gemeinsame E2E-Hilfen: Kampagne bis zum Epilog, Glutriff erreichen, Riffsäulen finden.
 */
import { expect, type Page } from '@playwright/test';
import { TUNING } from '../../src/config/tuning';
import { type S, adv, advUntil, call, st } from './m3-qa-helpers';

/** Sieg in Mission 5 (Debug) und Kampagnenende ⇒ Epilog-Tafel offen */
export async function toEpilog(page: Page) {
  expect(await call(page, 'winMission', 'm4')).toBe(true);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  await adv(page, 2);
  let s: S = await st(page);
  expect(s.ember.campaign.unlocked).toBe(false);
  expect(await call(page, 'winMission', 'm5')).toBe(true);
  expect(await call(page, 'campaignEnd')).toBe(true);
  await advUntil(page, "s.hud.overlay === 'epilog'", 60 * (TUNING.campaign.epilogDelay + 6), 10);
  s = await st(page);
  expect(s.ember.campaign.unlocked).toBe(true);
  return s;
}

/** Kampagne beendet, Epilog geschlossen, Insel an H */
export async function atEyeDone(page: Page) {
  await toEpilog(page);
  await page.locator('#panel .pn-btn').first().click();
  await adv(page, 5);
}

/** Glutriff ohne Fahrt: Kampagne beendet, Insel sofort an I (Stufe 1) */
export async function toAshHarbor(page: Page) {
  expect(await call(page, 'winMission', 'm4')).toBe(true);
  expect(await call(page, 'travelTo', 'H', { instant: true })).toBe('');
  expect(await call(page, 'winMission', 'm5')).toBe(true);
  expect(await call(page, 'travelTo', 'I', { instant: true })).toBe('');
  await adv(page, 2);
  const s: S = await st(page);
  expect(s.ember.region).toBe('ember');
  expect(s.ember.level).toBe(1);
  return s;
}

/** erste wirkende Riffsäule eines Wegpunkts */
export const riffColumn = (s: S) => s.ember.columns.find((c: S) => c.on && c.kind === 'riff');

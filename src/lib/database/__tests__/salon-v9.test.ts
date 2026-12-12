import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../db';
import {
  exportDatabaseToJson,
  restoreDatabaseFromJson,
  getRegisteredTableNames,
} from '../../export/json-backup';

describe('Dexie v9 Salon Tables & Backup Coverage', () => {
  beforeEach(async () => {
    await db.salonStylists.clear();
    await db.salonAppointments.clear();
  });

  it('includes salonStylists and salonAppointments in registered backup tables', () => {
    const tables = getRegisteredTableNames();
    expect(tables).toContain('salonStylists');
    expect(tables).toContain('salonAppointments');
  });

  it('exports and restores salonStylists and salonAppointments with integer paise', async () => {
    const now = new Date().toISOString();
    await db.salonStylists.add({
      name: 'Priya',
      commissionPercent: 25,
      isActive: true,
      createdAt: now,
    });
    await db.salonAppointments.add({
      date: '2026-12-12',
      slotTime: '11:00 AM',
      stylistName: 'Priya',
      clientName: 'Ananya',
      clientPhone: '9876543210',
      serviceName: 'Haircut & Spa',
      servicePricePaise: 125000,
      status: 'booked',
      createdAt: now,
      updatedAt: now,
    });

    const json = await exportDatabaseToJson();
    await db.salonStylists.clear();
    await db.salonAppointments.clear();

    const res = await restoreDatabaseFromJson(json);
    expect(res.success).toBe(true);

    const stylists = await db.salonStylists.toArray();
    const appts = await db.salonAppointments.toArray();

    expect(stylists.length).toBe(1);
    expect(stylists[0].name).toBe('Priya');
    expect(appts.length).toBe(1);
    expect(appts[0].servicePricePaise).toBe(125000);
    expect(appts[0].clientName).toBe('Ananya');
  });
});

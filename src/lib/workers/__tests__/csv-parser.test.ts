import { describe, it, expect } from 'vitest';
import { parseCsvAsync, parseCsvLine } from '../csv-parser';

describe('Block 3 (P4): High-Performance Non-Blocking CSV Parser', () => {
  it('correctly parses CSV lines handling quotes and commas', () => {
    const line = 'Basmati Rice,"Rice, Grains & Pulses",kg,120.50,"890123"';
    const parsed = parseCsvLine(line);
    expect(parsed).toEqual(['Basmati Rice', 'Rice, Grains & Pulses', 'kg', '120.50', '890123']);
  });

  it('correctly parses bulk product CSV rows into typed integer-paise product records', async () => {
    const csvContent = `Name,Category,Unit,SellingPrice,MRP,CostPrice,GSTRate,Barcode,Stock
Basmati Rice Premium 1kg,Grains,kg,120,140,95,0,890123456701,50
Tata Salt 1kg,Spices,pkt,28.50,28.50,24,0,890123456702,100
Fortune Sunlite Oil 1L,Oils,pkt,135.25,145,120,5,890123456703,40`;

    let lastProgress = 0;
    const rows = await parseCsvAsync(csvContent, (pct) => {
      lastProgress = pct;
    });

    expect(rows.length).toBe(3);
    expect(lastProgress).toBe(100);

    expect(rows[0].name).toBe('Basmati Rice Premium 1kg');
    expect(rows[0].sellingPrice).toBe(120);
    expect(rows[0].sellingPricePaise).toBe(12000);
    expect(rows[0].mrpPaise).toBe(14000);
    expect(rows[0].costPricePaise).toBe(9500);
    expect(rows[0].isValid).toBe(true);

    expect(rows[1].sellingPrice).toBe(28.5);
    expect(rows[1].sellingPricePaise).toBe(2850);

    expect(rows[2].sellingPrice).toBe(135.25);
    expect(rows[2].sellingPricePaise).toBe(13525);
  });

  it('detects invalid rows such as missing names or negative prices', async () => {
    const invalidCsv = `Name,Category,Unit,SellingPrice
,Grains,kg,120
Invalid Price Item,Spices,pkt,-10`;

    const rows = await parseCsvAsync(invalidCsv);
    expect(rows.length).toBe(2);
    expect(rows[0].isValid).toBe(false);
    expect(rows[0].error).toContain('Missing product name');
    expect(rows[1].isValid).toBe(false);
    expect(rows[1].error).toContain('Selling price must be > 0');
  });
});


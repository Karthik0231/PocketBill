import { describe, it, expect } from 'vitest';
import { matchesTransliterated } from '@/lib/utils/transliteration';

describe('Block UX: Keyboard Fast-Keys, Multiplier, and Cart Recovery', () => {
  it('correctly parses quantity multiplier expressions in POS search', () => {
    function parseMultiplier(input: string): { qty: number; query: string } {
      const trimmed = input.trim();
      const multMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*[*xX]\s*(.+)$/);
      if (multMatch) {
        return {
          qty: parseFloat(multMatch[1]),
          query: multMatch[2].trim().toLowerCase(),
        };
      }
      return {
        qty: 1,
        query: trimmed.toLowerCase(),
      };
    }

    expect(parseMultiplier('5*sugar')).toEqual({ qty: 5, query: 'sugar' });
    expect(parseMultiplier('3 * 8901234567890')).toEqual({ qty: 3, query: '8901234567890' });
    expect(parseMultiplier('2.5 * rice')).toEqual({ qty: 2.5, query: 'rice' });
    expect(parseMultiplier('10xSoap')).toEqual({ qty: 10, query: 'soap' });
    expect(parseMultiplier('regular tea')).toEqual({ qty: 1, query: 'regular tea' });
  });

  it('correctly simulates cart item undo removal preserving array position', () => {
    interface CartItem {
      id: string;
      name: string;
      quantity: number;
    }

    let cart: CartItem[] = [
      { id: '1', name: 'Wheat Flour', quantity: 1 },
      { id: '2', name: 'Mustard Oil', quantity: 2 },
      { id: '3', name: 'Sugar 1kg', quantity: 5 },
    ];

    // Remove item at index 1
    const removeIdx = 1;
    const removedItem = cart[removeIdx];
    cart = cart.filter((it) => it.id !== removedItem.id);

    expect(cart.length).toBe(2);
    expect(cart.map((c) => c.id)).toEqual(['1', '3']);

    // Perform Undo
    cart.splice(removeIdx, 0, removedItem);

    expect(cart.length).toBe(3);
    expect(cart[1]).toEqual({ id: '2', name: 'Mustard Oil', quantity: 2 });
    expect(cart.map((c) => c.id)).toEqual(['1', '2', '3']);
  });

  it('validates transliteration query in command palette', () => {
    const products = [
      { id: 'p1', name: 'Madhur Pure Sugar', category: 'Grocery' },
      { id: 'p2', name: 'Fortune Sunlite Sunflower Oil', category: 'Oils' },
      { id: 'p3', name: 'Aashirvaad Superior MP Atta', category: 'Flour' },
    ];

    const results = products.filter((p) => matchesTransliterated(p.name, 'cheeni'));
    expect(results.length).toBe(1);
    expect(results[0].id).toBe('p1');

    const oilResults = products.filter((p) => matchesTransliterated(p.name, 'tel'));
    expect(oilResults.length).toBe(1);
    expect(oilResults[0].id).toBe('p2');
  });
});


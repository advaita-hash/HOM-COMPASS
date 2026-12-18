import { describe, expect, it } from 'vitest';
import { findRemedyMentions } from './remedyResolve';

const found = (text: string) => findRemedyMentions(text).map((m) => [text.slice(m.start, m.end), m.name]);

describe('remedy names in running text', () => {
  it('finds dotted abbreviations, full names, first words and shortened names', () => {
    expect(found('Compare: Ign., Nux-v., Puls.')).toEqual([
      ['Ign.', 'Ignatia Amara'],
      ['Nux-v.', 'Nux Vomica'],
      ['Puls.', 'Pulsatilla Pratensis'],
    ]);
    expect(found('Better than Nux vomica; follows Rhus tox. and Calc. carb. well; like Pulsatilla.')).toEqual([
      ['Nux vomica', 'Nux Vomica'],
      ['Rhus tox.', 'Rhus Toxicodendron'],
      ['Calc. carb.', 'Calcarea Carbonica'],
      ['Pulsatilla', 'Pulsatilla Pratensis'],
    ]);
    expect(found('Gave Nat mur 200, then Sulphur. Later Sulph.')).toEqual([
      ['Nat mur', 'Natrium Muriaticum'],
      ['Sulphur', 'Sulphur'],
      ['Sulph.', 'Sulphur'],
    ]);
  });

  it('reads undotted abbreviations in brackets, as Boericke writes them', () => {
    expect(found('wet weather ( Caust ), worse ( Phos ac; Kali bich ) but (Chest) and (Hering)')).toEqual([
      ['Caust', 'Causticum'],
      ['Phos ac', 'Phosphoricum Acidum'],
      ['Kali bich', 'Kalium Bichromicum'],
    ]);
  });

  it('links a genus word only when one remedy is plainly meant', () => {
    expect(found('Calcarea and Mercurius, but not Crotalus or Natrum alone')).toEqual([
      ['Calcarea', 'Calcarea Carbonica'],
      ['Mercurius', 'Mercurius Solubilis'],
    ]);
  });

  it('leaves ordinary words alone', () => {
    for (const text of [
      'Bitter taste. Still worse at night. Bell-like ringing; In the head; Wild delirium.',
      'Cancer of the breast. Malaria. Serum oozes. Dreaming of the dead. Chin trembles.',
      'nux vomica in lower case, and an undotted Puls or Ign',
    ])
      expect(found(text)).toEqual([]);
  });
});

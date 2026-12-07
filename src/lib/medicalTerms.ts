// ---------------------------------------------------------------------------
// The same medical word across old and modern books. The classics print
// "hæmorrhage", "œdema", "phthisis" and "dropsy"; modern textbooks print
// "hemorrhage", "edema", "tuberculosis". Search uses this so a word typed one
// way also finds the others.
//
// Related terms are close, not identical ("dropsy" covers more than "oedema"),
// so the search screen names the terms it added.
// ---------------------------------------------------------------------------

/** Letter groups spelled differently in British, American and ligature print. */
const SPELLING: string[][] = [
  ['haem', 'hem'],
  ['oedem', 'edem'],
  ['aemi', 'emi'], // anaemia, uraemia, septicaemia, hyperaemia, ischaemia
  ['rrhoea', 'rrhea'], // diarrhoea, leucorrhoea, gonorrhoea, otorrhoea
  ['pnoe', 'pne'], // dyspnoea, apnoea
  ['aesth', 'esth'],
  ['caec', 'cec'],
  ['faec', 'fec'],
  ['foet', 'fet'],
  ['paed', 'ped'],
  ['gynaec', 'gynec'],
  ['oesoph', 'esoph'],
  ['oestr', 'estr'],
  ['aetio', 'etio'],
  ['coeliac', 'celiac'],
  ['ozaen', 'ozen'],
  ['praecord', 'precord'],
  ['leuc', 'leuk'],
  ['tumour', 'tumor'],
  ['goitre', 'goiter'],
  ['fibre', 'fiber'],
  ['sulph', 'sulf'],
  ['odour', 'odor'],
  ['labour', 'labor'],
  ['colour', 'color'],
];

/**
 * A word in every spelling it may be printed in, itself first. A swap that
 * makes a non-word ("them" → "thaem") is harmless: it matches nothing.
 */
export function spellings(term: string): string[] {
  const out = new Set([term]);
  for (const family of SPELLING) {
    // longest first, so "oedem" is swapped whole and not as its inner "edem"
    const any = new RegExp([...family].sort((a, b) => b.length - a.length).join('|'), 'g');
    for (const s of [...out]) for (const b of family) out.add(s.replace(any, b));
  }
  for (const s of [...out]) {
    if (s.includes('ae')) out.add(s.split('ae').join('æ'));
    if (s.includes('oe')) out.add(s.split('oe').join('œ'));
  }
  return [...out];
}

/** Old and modern names for the same or nearly the same thing. */
const RELATED: string[][] = [
  ['dropsy', 'dropsical', 'oedema', 'anasarca'],
  ['phthisis', 'consumption', 'tuberculosis'],
  ['scrofula', 'scrofulous', 'tuberculous lymphadenitis'],
  ['ague', 'intermittent fever', 'malaria'],
  ['apoplexy', 'stroke', 'cerebral haemorrhage'],
  ['palsy', 'paralysis'],
  ['paralysis agitans', 'shaking palsy', 'parkinsonism', "parkinson's"],
  ['tabes dorsalis', 'locomotor ataxia'],
  ['chorea', "st. vitus", 'st vitus'],
  ['quinsy', 'peritonsillar abscess'],
  ['gravel', 'renal calculi', 'kidney stone', 'nephrolithiasis', 'urolithiasis'],
  ["bright's disease", 'nephritis', 'glomerulonephritis'],
  ['albuminuria', 'proteinuria'],
  ['grippe', 'influenza'],
  ['lockjaw', 'tetanus', 'trismus'],
  ['podagra', 'gout'],
  ['chilblains', 'pernio'],
  ['felon', 'whitlow', 'panaritium', 'paronychia'],
  ['stye', 'hordeolum'],
  ['furuncle', 'boil', 'boils'],
  ['ringworm', 'tinea'],
  ['warts', 'condylomata', 'verruca'],
  ['hives', 'urticaria', 'nettle rash'],
  ['zona', 'zoster', 'shingles'],
  ['tetter', 'salt rheum', 'eczema'],
  ['erysipelas', "st. anthony's fire"],
  ['pruritus', 'itching'],
  ['rhagades', 'fissures', 'cracks'],
  ['cicatrix', 'scar'],
  ['ecchymosis', 'bruise'],
  ['scirrhus', 'scirrhous', 'carcinoma'],
  ['piles', 'haemorrhoids'],
  ['costiveness', 'constipation'],
  ['dyspepsia', 'indigestion'],
  ['pyrosis', 'heartburn', 'water-brash'],
  ['eructation', 'eructations', 'belching'],
  ['singultus', 'hiccough', 'hiccup'],
  ['emesis', 'vomiting'],
  ['tympanites', 'meteorism', 'abdominal distension'],
  ['gastralgia', 'epigastric pain'],
  ['cholera morbus', 'gastroenteritis'],
  ['summer complaint', 'cholera infantum', 'infantile diarrhoea'],
  ['ascarides', 'threadworms', 'pinworms', 'seat-worms'],
  ['jaundice', 'icterus'],
  ['typhoid', 'enteric fever'],
  ['pyrexia', 'fever'],
  ['variola', 'smallpox', 'small-pox'],
  ['varicella', 'chickenpox', 'chicken-pox'],
  ['measles', 'rubeola', 'morbilli'],
  ['mumps', 'parotitis'],
  ['scarlatina', 'scarlet fever'],
  ['pertussis', 'whooping cough'],
  ['coryza', 'common cold', 'cold in the head', 'rhinitis'],
  ['ozaena', 'atrophic rhinitis'],
  ['epistaxis', 'nosebleed', 'nose-bleed'],
  ['aphonia', 'loss of voice'],
  ['dyspnoea', 'difficult breathing', 'breathlessness', 'shortness of breath'],
  ['expectoration', 'sputum'],
  ['hydrothorax', 'pleural effusion'],
  ['cephalalgia', 'headache'],
  ['hemicrania', 'migraine', 'sick headache'],
  ['prosopalgia', 'facial neuralgia', 'trigeminal neuralgia', 'tic douloureux'],
  ['odontalgia', 'toothache'],
  ['otalgia', 'earache'],
  ['otorrhoea', 'ear discharge', 'discharge from the ear'],
  ['dentition', 'teething'],
  ['ptyalism', 'salivation', 'sialorrhoea'],
  ['aphthae', 'thrush', 'canker sores', 'mouth ulcers'],
  ['giddiness', 'vertigo', 'dizziness'],
  ['sleeplessness', 'insomnia'],
  ['somnolence', 'drowsiness', 'sleepiness'],
  ['fainting', 'syncope'],
  ['lassitude', 'weariness', 'tiredness', 'fatigue'],
  ['debility', 'weakness', 'prostration'],
  ['marasmus', 'emaciation'],
  ['melancholia', 'melancholy', 'depression'],
  ['neurasthenia', 'nervous exhaustion', 'brain-fag'],
  ['ophthalmia', 'conjunctivitis'],
  ['amaurosis', 'blindness', 'loss of vision'],
  ['strabismus', 'squint'],
  ['diplopia', 'double vision'],
  ['epiphora', 'lachrymation', 'watering of the eyes'],
  ['exophthalmic goitre', "graves' disease", 'hyperthyroidism'],
  ['goitre', 'struma'],
  ['rachitis', 'rickets'],
  ['chlorosis', 'chlorotic', 'iron deficiency anaemia'],
  ['torticollis', 'wry neck'],
  ['lumbago', 'low back pain', 'backache'],
  ['enuresis', 'bedwetting', 'wetting the bed'],
  ['strangury', 'dysuria', 'painful urination'],
  ['micturition', 'urination'],
  ['gleet', 'chronic gonorrhoea', 'urethral discharge'],
  ['spermatorrhoea', 'seminal emissions'],
  ['catamenia', 'menses', 'menstruation'],
  ['climacteric', 'menopause', 'change of life'],
  ['leucorrhoea', 'fluor albus', 'vaginal discharge'],
  ['metrorrhagia', 'uterine haemorrhage', 'flooding'],
  ['miscarriage', 'abortion'],
  ['parturition', 'childbirth', 'confinement'],
  ['puerperal fever', 'childbed fever', 'puerperal sepsis'],
  ['milk-leg', 'phlegmasia alba dolens', 'deep vein thrombosis'],
];

/** Every spelling of every member → its group. */
const GROUP_OF = new Map<string, string[]>();
for (const group of RELATED) for (const member of group) for (const s of spellings(member)) GROUP_OF.set(s, group);

/** The other names for a term ("dropsy" → oedema, anasarca, …); none if it has no group. */
export function relatedTerms(term: string): string[] {
  const mine = spellings(term);
  const group = mine.map((s) => GROUP_OF.get(s)).find(Boolean);
  return group ? group.filter((m) => !spellings(m).some((s) => mine.includes(s))) : [];
}

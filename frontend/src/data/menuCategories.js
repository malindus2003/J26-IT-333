export const MAIN_MENU_CATEGORIES = [
  'Appetizers & Starters',
  'Soups & Salads',
  'Mains / Entrées',
  'Sides & Accompaniments',
  'Desserts',
  'Beverages',
  'Pizza',
  'Seafood',
];

/**
 * Maps any legacy, POS, or dataset dish category cleanly onto one of the
 * standard restaurant main categories.
 */
export function mapToMainMenuCategory(rawCategory, dishName = '') {
  const cat = String(rawCategory || '').trim().toLowerCase();
  const name = String(dishName || '').trim().toLowerCase();

  const exactMatch = MAIN_MENU_CATEGORIES.find((c) => c.toLowerCase() === cat);
  if (exactMatch) return exactMatch;

  if (cat.includes('pizza')) {
    return 'Pizza';
  }
  if (cat.includes('seafood')) {
    return 'Seafood';
  }
  if (cat.includes('appetizer') || cat.includes('starter') || cat.includes('snack')) {
    return 'Appetizers & Starters';
  }
  if (cat.includes('side') || cat.includes('accompaniment') || cat.includes('bites')) {
    return 'Sides & Accompaniments';
  }
  if (cat.includes('salad') || (cat.includes('soup') && !cat.includes('asian main'))) {
    return 'Soups & Salads';
  }
  if (cat.includes('soup & asian main')) {
    if (name.includes('soup') || name.includes('salad') || name.includes('broth')) {
      return 'Soups & Salads';
    }
    return 'Mains / Entrées';
  }
  if (cat.includes('dessert') || cat.includes('pastry') || cat.includes('sweet')) {
    return 'Desserts';
  }
  if (
    cat.includes('beverage') ||
    cat.includes('drink') ||
    cat.includes('bar') ||
    cat.includes('juice') ||
    cat.includes('coffee')
  ) {
    return 'Beverages';
  }

  return 'Mains / Entrées';
}

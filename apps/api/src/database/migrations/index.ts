import { EnablePgvector1793102400000 } from './1793102400000-EnablePgvector.js';
import { CreateUsers1793361270294 } from './1793361270294-CreateUsers.js';
import { CreateRefreshTokens1796314315143 } from './1796314315143-CreateRefreshTokens.js';

/**
 * Every migration, oldest first. After generating a new migration,
 * import it here and add it to the end of the list.
 */
export const migrations = [
  EnablePgvector1793102400000,
  CreateUsers1793361270294,
  CreateRefreshTokens1796314315143,
];

import { EnablePgvector1793102400000 } from './1793102400000-EnablePgvector.js';
import { CreateUsers1793361270294 } from './1793361270294-CreateUsers.js';
import { CreateRefreshTokens1796314315143 } from './1796314315143-CreateRefreshTokens.js';
import { CreateDocuments1796831273285 } from './1796831273285-CreateDocuments.js';
import { IndexDocuments1797105575284 } from './1797105575284-IndexDocuments.js';
import { CreateQuestionLog1797352246770 } from './1797352246770-CreateQuestionLog.js';
import { AddDemoAccount1797353500000 } from './1797353500000-AddDemoAccount.js';

/**
 * Every migration, oldest first. After generating a new migration,
 * import it here and add it to the end of the list.
 */
export const migrations = [
  EnablePgvector1793102400000,
  CreateUsers1793361270294,
  CreateRefreshTokens1796314315143,
  CreateDocuments1796831273285,
  IndexDocuments1797105575284,
  CreateQuestionLog1797352246770,
  AddDemoAccount1797353500000,
];

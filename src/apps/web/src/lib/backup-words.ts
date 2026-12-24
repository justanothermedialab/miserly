/**
 * backup-words.ts: what Settings says of the daily backups, in the window and on a phone (SET1 RD9).
 */
import type { BackupProblem } from './server/db/backups';

const WHY: Record<BackupProblem, string> = {
  space: "There isn't enough disk space. ",
  folder: "Miserly can't write to the backups folder. ",
  damaged: "The backup was damaged, so it wasn't kept. ",
  other: '',
};

export const backupFailed = (problem: BackupProblem) => `Today's backup failed. ${WHY[problem]}Miserly will keep trying.`;

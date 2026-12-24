import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';

export function resolveFileManagerCommand(platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') return 'explorer.exe';
  if (platform === 'darwin') return 'open';
  return 'xdg-open';
}

/**
 * Ensures the folder exists and opens it in the host OS file manager.
 */
export async function openFolderInFileManager(folderPath: string): Promise<string> {
  await mkdir(folderPath, { recursive: true });
  const command = resolveFileManagerCommand();

  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, [folderPath], {
      detached: true,
      stdio: 'ignore',
    });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });

  return folderPath;
}

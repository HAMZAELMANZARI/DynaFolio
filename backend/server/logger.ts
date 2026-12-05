type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type LogMeta = Record<string, unknown>;

function emit(level: LogLevel, message: string, meta: LogMeta = {}): void {
  const entry = JSON.stringify({ ts: new Date().toISOString(), level, message, ...meta });
  if (level === 'error' || level === 'warn') {
    process.stderr.write(`${entry}\n`);
    return;
  }
  process.stdout.write(`${entry}\n`);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const logger = {
  debug(message: string, meta?: LogMeta): void {
    emit('debug', message, meta);
  },
  info(message: string, meta?: LogMeta): void {
    emit('info', message, meta);
  },
  warn(message: string, meta?: LogMeta): void {
    emit('warn', message, meta);
  },
  error(message: string, meta?: LogMeta): void {
    emit('error', message, meta);
  },
  fromError(message: string, error: unknown, meta?: LogMeta): void {
    emit('error', message, { ...meta, error: errorMessage(error) });
  },
};

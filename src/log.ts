export type Level = "DEBUG" | "INFO" | "WARN" | "ERROR";

export type Logger = (level: Level, event: string, details?: Record<string, unknown>) => void;

export function createLogger(write: (line: string) => void, runId: string): Logger {
  return (level, event, details = {}) => {
    write(`${JSON.stringify({ ...details, time: new Date().toISOString(), level, event, runId })}\n`);
  };
}

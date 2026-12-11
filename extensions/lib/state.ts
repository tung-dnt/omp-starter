// Persistent answers from the setup wizard.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/** The values of omp's `memory.backend` setting. */
export type MemoryBackend = "off" | "local" | "hindsight" | "mnemopi" | "sharpshooter";

/** Memory step (`/starter memory`): which omp memory backend the agent rules describe. */
export interface MemoryState {
	status: "done" | "skipped";
	/** Backend chosen in the step; absent = unknown (read `memory.backend` live when needed). */
	backend?: MemoryBackend;
}

export interface SetupState {
	agentSkills?: "done" | "skipped";
	models?: "done" | "skipped";
	/** Optional TypeSafe Jev judge (`/starter jev`). */
	jev?: "done" | "skipped";
	/** Memory backend (`/starter memory`). */
	memory?: MemoryState;
}

export const HOME = os.homedir();
export const STATE_FILE = path.join(HOME, ".omp", "agent", "omp-starter.json");

export function tildify(p: string): string {
	return p === HOME ? "~" : p.startsWith(HOME + path.sep) ? `~/${p.slice(HOME.length + 1)}` : p;
}

export function readState(file = STATE_FILE): SetupState {
	try {
		return JSON.parse(fs.readFileSync(file, "utf8")) as SetupState;
	} catch {
		return {};
	}
}

export function writeState(next: SetupState, file = STATE_FILE): void {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
}

export function updateState(patch: Partial<SetupState>, file = STATE_FILE): SetupState {
	const next = { ...readState(file), ...patch };
	writeState(next, file);
	return next;
}

export interface EditorCommand {
  label: string;
  redo: () => void;
  undo: () => void;
}

export class CommandHistory {
  private undoStack: EditorCommand[] = [];
  private redoStack: EditorCommand[] = [];
  private readonly maxHistory: number;

  constructor(maxHistory = 80) {
    this.maxHistory = maxHistory;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  execute(cmd: EditorCommand): void {
    cmd.redo();
    this.undoStack.push(cmd);
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  undo(): EditorCommand | null {
    const cmd = this.undoStack.pop() ?? null;
    if (!cmd) return null;
    cmd.undo();
    this.redoStack.push(cmd);
    return cmd;
  }

  redo(): EditorCommand | null {
    const cmd = this.redoStack.pop() ?? null;
    if (!cmd) return null;
    cmd.redo();
    this.undoStack.push(cmd);
    return cmd;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}

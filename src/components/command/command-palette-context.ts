import { createContext, useContext } from 'react';

export interface CommandPaletteApi {
  /** Abre a busca de ações e telas (o mesmo que Ctrl/⌘ + K). */
  open: () => void;
}

export const CommandPaletteContext = createContext<CommandPaletteApi>({ open: () => undefined });

export function useCommandPalette(): CommandPaletteApi {
  return useContext(CommandPaletteContext);
}

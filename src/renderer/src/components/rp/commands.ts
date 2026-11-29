export interface SlashCommand {
  name: string
  descriptionKey: string
}

export const SLASH_COMMANDS: SlashCommand[] = [
  { name: 'compact', descriptionKey: 'commandCompactDesc' },
  { name: 'clear', descriptionKey: 'commandClearDesc' },
  { name: 'new', descriptionKey: 'commandNewDesc' }
]

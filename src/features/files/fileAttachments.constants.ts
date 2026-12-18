export const ATTACH_MAX_FILE_BYTES = 26_214_400;

export const FILE_ATTACHMENTS_STRINGS = {
  uploadLabel: "Enviar arquivo",
  emptyLabel: "Nenhum arquivo anexado ainda.",
  downloadLabel: (filename: string): string => `Baixar ${filename}`,
  tooLarge: (name: string, maxMb: number): string =>
    `"${name}" é grande demais (máximo de ${maxMb} MB).`,
  unsupportedType: (name: string): string => `"${name}" tem um tipo de arquivo não suportado.`,
  uploadFailed: (name: string): string => `Falha ao enviar "${name}".`,
  downloadFailed: "Não foi possível abrir esse arquivo.",
} as const;

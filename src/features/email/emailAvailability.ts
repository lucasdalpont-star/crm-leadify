export interface EmailProviderFlags {
  googleConfigured: boolean;
  IMAP_ENABLED: boolean;
}

export function isEmailAvailable(mailboxCount: number, flags: EmailProviderFlags): boolean {
  return mailboxCount > 0 || flags.googleConfigured || flags.IMAP_ENABLED;
}

// ==============================================================================
// 1D Barcode (CODE128) Value Generator & Validator for Player Cards
// Format: YYYYMMDD + 7-digit Registration/License Number (e.g. 202007250000303)
// Strictly ASCII digits only (HID Scanner compatible, no Arabic or symbols)
// ==============================================================================

/**
 * Normalizes a birth date string into YYYYMMDD (8 ASCII digits).
 * Supports YYYY-MM-DD, DD/MM/YYYY, YYYY/MM/DD, and ISO timestamps.
 */
export function formatBirthDateYYYYMMDD(birthDate?: string | null): string {
  if (!birthDate) return "00000000";
  let clean = String(birthDate).trim();
  if (clean.includes("T")) clean = clean.split("T")[0];
  if (clean.includes(" ")) clean = clean.split(" ")[0];

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}${m.padStart(2, "0")}${d.padStart(2, "0")}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}${m.padStart(2, "0")}${d.padStart(2, "0")}`;
  }

  // Fallback: strip all non-digits
  const digits = clean.replace(/[^0-9]/g, "");
  return digits.length >= 8 ? digits.slice(0, 8) : digits.padStart(8, "0");
}

/**
 * Extracts and normalizes the player's registration/license number into ASCII alphanumeric/digits.
 * Defaults to 7-digit zero-padded player_id (e.g. 0000303).
 */
export function formatRegistrationNumber(player: any): string {
  const rawReg =
    player?.registration_number ||
    player?.license_number ||
    player?.player_id ||
    player?.id ||
    1;
  // Remove spaces, symbols, and any non-ASCII/Arabic characters
  const asciiOnly = String(rawReg).replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (!asciiOnly) return "0000001";
  return /^\d+$/.test(asciiOnly) ? asciiOnly.padStart(7, "0") : asciiOnly;
}

/**
 * Generates the unique 1D CODE128 barcode value for any player (new or existing):
 * Example: birth_date 25/07/2020 + reg 0000303 => "202007250000303"
 */
export function getPlayerBarcodeValue(player: any): string {
  const yyyymmdd = formatBirthDateYYYYMMDD(player?.birth_date);
  const regNum = formatRegistrationNumber(player);
  const combined = `${yyyymmdd}${regNum}`.replace(/[^A-Za-z0-9]/g, "");
  return combined || "000000000000001";
}

/**
 * Verifies that a generated barcode value is unique across all players.
 */
export function isPlayerBarcodeUnique(
  barcodeValue: string,
  players: any[],
  excludePlayerId?: number | null
): boolean {
  if (!barcodeValue) return false;
  return !(players || []).some((p: any) => {
    if (excludePlayerId && Number(p.player_id) === Number(excludePlayerId)) return false;
    return getPlayerBarcodeValue(p) === barcodeValue;
  });
}

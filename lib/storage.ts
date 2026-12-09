import {
  calculateBill,
  MAX_ITEMS,
  MAX_MONEY,
  MAX_PARTICIPANTS,
  MAX_ROUNDING,
  MAX_SHARE_WEIGHT,
  MAX_SUBTOTAL,
  resolvedParticipantName,
  type BillDraft,
  type BillItem,
  type Charge,
} from "./bill";

export const STORAGE_KEY = "splitdulu:v1";

type PersistedStateV4 = { version: 4; draft: BillDraft; recent: BillDraft[] };
type ReadResult = { draft: BillDraft | null; recent: BillDraft[]; error: string | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMoney(value: unknown, max = MAX_MONEY): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max;
}

function isCharge(value: unknown): value is Charge {
  return isRecord(value) && (
    (value.kind === "amount" && isMoney(value.value)) ||
    (value.kind === "percent" && isMoney(value.value, 10_000))
  );
}

function parseExtraFeeAmount(value: unknown): number | null {
  if (isMoney(value)) return value;
  if (isRecord(value) && isMoney(value.amount)) return value.amount;
  return null;
}

function isSharesMap(value: unknown): value is Record<string, number> {
  if (!isRecord(value)) return false;
  const entries = Object.entries(value);
  if (entries.length > MAX_PARTICIPANTS) return false;
  return entries.every(
    ([id, weight]) => id.length <= 100 && typeof weight === "number" && Number.isSafeInteger(weight) && weight >= 1 && weight <= MAX_SHARE_WEIGHT,
  );
}

function migrateQuickToItemized(
  participants: Array<{ id: string; name: string; quickAmount: number }>,
): BillItem[] {
  const items: BillItem[] = [];
  participants.forEach((participant, index) => {
    if (participant.quickAmount > 0 && items.length < MAX_ITEMS) {
      items.push({
        id: `migrated-${participant.id}`,
        name: `Bagian ${resolvedParticipantName(participant, index)}`.slice(0, 60),
        unitPrice: participant.quickAmount,
        quantity: 1,
        shares: { [participant.id]: 1 },
      });
    }
  });
  return items;
}

function parseModernBill(value: unknown): BillDraft | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length > 100 || typeof value.title !== "string" || value.title.length > 100) return null;
  if (value.mode !== "equal" && value.mode !== "quick" && value.mode !== "itemized") return null;
  if (!Array.isArray(value.participants) || value.participants.length > MAX_PARTICIPANTS || !Array.isArray(value.items) || value.items.length > MAX_ITEMS) return null;
  if (!isMoney(value.equalSubtotal, MAX_SUBTOTAL) || !isCharge(value.discount) || !isCharge(value.service) || !isCharge(value.tax)) return null;
  const extraFee = parseExtraFeeAmount(value.extraFee);
  if (extraFee === null) return null;
  if (typeof value.rounding !== "number" || !Number.isSafeInteger(value.rounding) || Math.abs(value.rounding) > MAX_ROUNDING) return null;
  if (value.receiptTotal !== null && !isMoney(value.receiptTotal, MAX_SUBTOTAL)) return null;
  if (typeof value.createdAt !== "string" || typeof value.updatedAt !== "string" || Number.isNaN(Date.parse(value.createdAt)) || Number.isNaN(Date.parse(value.updatedAt))) return null;

  const rawParticipants: Array<{ id: string; name: string; quickAmount: number }> = [];
  for (const participant of value.participants) {
    if (
      !isRecord(participant) ||
      typeof participant.id !== "string" || participant.id.length > 100 ||
      typeof participant.name !== "string" || participant.name.length > 60
    ) {
      return null;
    }
    const quickAmount = isMoney(participant.quickAmount) ? participant.quickAmount : 0;
    rawParticipants.push({ id: participant.id, name: participant.name, quickAmount });
  }

  let items: BillItem[] = [];
  for (const item of value.items) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" || item.id.length > 100 ||
      typeof item.name !== "string" || item.name.length > 100 ||
      !isMoney(item.unitPrice) || !isMoney(item.quantity, 99) ||
      !isSharesMap(item.shares)
    ) {
      return null;
    }
    items.push({
      id: item.id,
      name: item.name,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      shares: item.shares,
    });
  }

  let mode: BillDraft["mode"];
  if (value.mode === "quick") {
    const migrated = migrateQuickToItemized(rawParticipants);
    if (migrated.length > 0) {
      mode = "itemized";
      items = migrated;
    } else {
      mode = "equal";
    }
  } else {
    mode = value.mode;
  }

  return {
    id: value.id,
    title: value.title,
    mode,
    participants: rawParticipants.map(({ id, name }) => ({ id, name })),
    equalSubtotal: value.equalSubtotal,
    items,
    discount: value.discount,
    service: value.service,
    tax: value.tax,
    extraFee,
    rounding: value.rounding,
    receiptTotal: value.receiptTotal,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

export function isBillDraft(value: unknown): value is BillDraft {
  return parseModernBill(value) !== null;
}

function migrateLegacyV1Bill(value: unknown): BillDraft | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length > 100 || typeof value.title !== "string" || value.title.length > 100) return null;
  if (value.mode !== "quick" && value.mode !== "itemized") return null;
  if (!Array.isArray(value.participants) || value.participants.length > MAX_PARTICIPANTS || !Array.isArray(value.items) || value.items.length > MAX_ITEMS) return null;
  if (!isMoney(value.quickSubtotal, MAX_SUBTOTAL) || !isMoney(value.discount) || !isCharge(value.tax) || !isCharge(value.service)) return null;
  if (typeof value.createdAt !== "string" || typeof value.updatedAt !== "string" || Number.isNaN(Date.parse(value.createdAt)) || Number.isNaN(Date.parse(value.updatedAt))) return null;

  const rawParticipants: Array<{ id: string; name: string; quickAmount: number }> = [];
  for (const participant of value.participants) {
    if (!isRecord(participant) || typeof participant.id !== "string" || participant.id.length > 100 || typeof participant.name !== "string" || participant.name.length > 60 || !isMoney(participant.quickAmount)) {
      return null;
    }
    rawParticipants.push({
      id: participant.id,
      name: participant.name,
      quickAmount: participant.quickAmount,
    });
  }

  let items: BillItem[] = [];
  for (const item of value.items) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" || item.id.length > 100 ||
      typeof item.name !== "string" || item.name.length > 100 ||
      !isMoney(item.unitPrice) || !isMoney(item.quantity, 99) ||
      !Array.isArray(item.participantIds) || item.participantIds.length > MAX_PARTICIPANTS ||
      !item.participantIds.every((id: unknown) => typeof id === "string" && id.length <= 100)
    ) {
      return null;
    }
    const shares: Record<string, number> = {};
    for (const ownerId of item.participantIds) shares[ownerId] = 1;
    items.push({
      id: item.id,
      name: item.name,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      shares,
    });
  }

  let mode: BillDraft["mode"] = "itemized";
  if (value.mode === "quick") {
    const migrated = migrateQuickToItemized(rawParticipants);
    if (migrated.length > 0) {
      items = migrated;
    } else {
      mode = "equal";
    }
  }

  return {
    id: value.id,
    title: value.title,
    mode,
    participants: rawParticipants.map(({ id, name }) => ({ id, name })),
    equalSubtotal: value.quickSubtotal,
    items,
    discount: { kind: "amount", value: value.discount },
    service: value.service,
    tax: value.tax,
    extraFee: 0,
    rounding: 0,
    receiptTotal: null,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

function parseBill(value: unknown, version: number): BillDraft | null {
  if (version === 4 || version === 3 || version === 2) return parseModernBill(value);
  if (version === 1) return migrateLegacyV1Bill(value);
  return null;
}

export function readPersistedState(): ReadResult {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { draft: null, recent: [], error: null };
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || (value.version !== 1 && value.version !== 2 && value.version !== 3 && value.version !== 4)) {
      return { draft: null, recent: [], error: null };
    }
    const version = value.version;
    const recent = Array.isArray(value.recent)
      ? value.recent
        .map((entry) => parseBill(entry, version))
        .filter((bill): bill is BillDraft => bill !== null && calculateBill(bill).canProceed)
        .slice(0, 5)
      : [];
    const draft = parseBill(value.draft, version);
    return { draft, recent, error: null };
  } catch (error) {
    if (error instanceof SyntaxError) return { draft: null, recent: [], error: null };
    return { draft: null, recent: [], error: "Penyimpanan browser tidak tersedia. Bill tetap bisa dipakai selama tab ini terbuka." };
  }
}

export function writePersistedState(draft: BillDraft, recent: BillDraft[]): string | null {
  const value: PersistedStateV4 = { version: 4, draft, recent: recent.slice(0, 5) };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    return null;
  } catch {
    return "Penyimpanan browser tidak tersedia. Bill tetap bisa dipakai selama tab ini terbuka.";
  }
}

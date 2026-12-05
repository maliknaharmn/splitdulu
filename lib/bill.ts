export const MAX_PARTICIPANTS = 20;
export const MAX_ITEMS = 50;
export const MAX_MONEY = 1_000_000_000;
export const MAX_SUBTOTAL = 1_000_000_000_000;
export const MAX_ROUNDING = 100_000;
export const MAX_SHARE_WEIGHT = 99;

export type BillMode = "equal" | "quick" | "itemized";
export type Charge = { kind: "percent" | "amount"; value: number };
export type SplitStrategy = "proportional" | "equal";
export type TaxBasis = "after_service" | "subtotal_after_discount";
export type PayerMode = "none" | "single" | "multi";

export type Participant = {
  id: string;
  name: string;
  quickAmount: number;
  paidAmount: number;
};

export type BillItem = {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  shares: Record<string, number>;
};

export type ExtraFee = {
  label: string;
  amount: number;
  splitBy: SplitStrategy;
};

export type BillDraft = {
  id: string;
  title: string;
  mode: BillMode;
  participants: Participant[];
  equalSubtotal: number;
  items: BillItem[];
  discount: Charge;
  service: Charge;
  tax: Charge;
  taxBasis: TaxBasis;
  extraFee: ExtraFee;
  rounding: number;
  payerMode: PayerMode;
  payerId: string | null;
  paymentNote: string;
  receiptTotal: number | null;
  createdAt: string;
  updatedAt: string;
};

export type ValidationError = { field: string; message: string; itemId?: string };

export type ItemShare = {
  itemId: string;
  name: string;
  quantity: number;
  amount: number;
  shareWeight: number;
  totalWeight: number;
  ownerCount: number;
};

export type PersonBreakdown = {
  id: string;
  name: string;
  gross: number;
  discount: number;
  service: number;
  tax: number;
  extraFee: number;
  rounding: number;
  total: number;
  paid: number;
  net: number;
  itemShares: ItemShare[];
};

export type Settlement = { fromId: string; fromName: string; toId: string; toName: string; amount: number };

export type BillCalculation = {
  subtotal: number;
  discount: number;
  service: number;
  tax: number;
  extraFee: number;
  rounding: number;
  total: number;
  people: PersonBreakdown[];
  settlements: Settlement[];
  checks: {
    paidTotal: number;
    paidDifference: number | null;
    receiptDifference: number | null;
  };
  errors: ValidationError[];
  canProceed: boolean;
};

export function createBlankBill(id = "draft"): BillDraft {
  const now = new Date().toISOString();
  return {
    id,
    title: "",
    mode: "equal",
    participants: [
      { id: "person-1", name: "", quickAmount: 0, paidAmount: 0 },
      { id: "person-2", name: "", quickAmount: 0, paidAmount: 0 },
    ],
    equalSubtotal: 0,
    items: [],
    discount: { kind: "amount", value: 0 },
    service: { kind: "percent", value: 0 },
    tax: { kind: "percent", value: 0 },
    taxBasis: "after_service",
    extraFee: { label: "Ongkir / Biaya lain", amount: 0, splitBy: "equal" },
    rounding: 0,
    payerMode: "none",
    payerId: null,
    paymentNote: "",
    receiptTotal: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function billTitle(bill: BillDraft): string {
  return bill.title.trim() || "Bill bareng";
}

export function extraFeeLabel(bill: BillDraft): string {
  return bill.extraFee.label.trim() || "Biaya lain";
}

export function resolvedParticipantName(participant: Pick<Participant, "name">, index: number): string {
  return participant.name.trim() || `Orang ${index + 1}`;
}

export function itemOwnerIds(item: BillItem): string[] {
  return Object.entries(item.shares)
    .filter(([, weight]) => Number.isSafeInteger(weight) && weight > 0)
    .map(([id]) => id);
}

export function hasDraftActivity(bill: BillDraft): boolean {
  if (bill.title.trim()) return true;
  if (bill.equalSubtotal > 0) return true;
  if (bill.items.length > 0) return true;
  if (bill.discount.value > 0 || bill.service.value > 0 || bill.tax.value > 0 || bill.extraFee.amount > 0 || bill.rounding !== 0) return true;
  if (bill.paymentNote.trim() || bill.payerMode !== "none") return true;
  if (bill.participants.length > 2) return true;
  return bill.participants.some((person) => person.name.trim() !== "" || person.quickAmount > 0 || person.paidAmount > 0);
}

function isMoney(value: number, max = MAX_MONEY): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= max;
}

export function allocate(total: number, weights: number[]): number[] {
  if (!Number.isSafeInteger(total) || total < 0 || weights.some((weight) => !Number.isSafeInteger(weight) || weight < 0)) {
    throw new Error("Alokasi membutuhkan bilangan bulat tidak negatif.");
  }
  if (weights.length === 0) return [];
  if (total === 0) return weights.map(() => 0);

  const sum = weights.reduce((current, weight) => current + BigInt(weight), BigInt(0));
  if (sum === BigInt(0)) throw new Error("Bobot alokasi tidak boleh semuanya nol.");

  const pieces = weights.map((weight, index) => {
    const numerator = BigInt(total) * BigInt(weight);
    return { index, amount: Number(numerator / sum), remainder: numerator % sum };
  });
  const allocated = pieces.reduce((current, piece) => current + piece.amount, 0);
  pieces.sort((first, second) => {
    if (first.remainder === second.remainder) return first.index - second.index;
    return first.remainder > second.remainder ? -1 : 1;
  });
  for (let remainder = total - allocated, index = 0; remainder > 0; remainder -= 1, index += 1) {
    pieces[index].amount += 1;
  }
  return pieces.sort((first, second) => first.index - second.index).map((piece) => piece.amount);
}

function roundHalfUpRatio(amount: number, basisPoints: number): number {
  return Number((BigInt(amount) * BigInt(basisPoints) + BigInt(5_000)) / BigInt(10_000));
}

function computeMultiSettlements(people: PersonBreakdown[]): Settlement[] {
  const creditors = people
    .map((person, index) => ({ index, id: person.id, name: person.name, remaining: person.net }))
    .filter((entry) => entry.remaining > 0)
    .sort((first, second) => second.remaining - first.remaining || first.index - second.index);

  const debtors = people
    .map((person, index) => ({ index, id: person.id, name: person.name, remaining: -person.net }))
    .filter((entry) => entry.remaining > 0)
    .sort((first, second) => second.remaining - first.remaining || first.index - second.index);

  const settlements: Settlement[] = [];
  let creditorIndex = 0;
  let debtorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amount = Math.min(debtor.remaining, creditor.remaining);
    if (amount > 0) {
      settlements.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amount,
      });
      debtor.remaining -= amount;
      creditor.remaining -= amount;
    }
    if (debtor.remaining === 0) debtorIndex += 1;
    if (creditor.remaining === 0) creditorIndex += 1;
  }

  return settlements;
}

export function calculateBill(bill: BillDraft): BillCalculation {
  const errors: ValidationError[] = [];
  const addError = (field: string, message: string, itemId?: string) => errors.push(itemId ? { field, message, itemId } : { field, message });

  if (bill.participants.length < 2 || bill.participants.length > MAX_PARTICIPANTS) {
    addError("participants", `Perlu 2–${MAX_PARTICIPANTS} orang.`);
  }

  const names = new Set<string>();
  const ids = new Set<string>();
  const participantIdSet = new Set<string>();

  bill.participants.forEach((participant, index) => {
    const rawName = participant.name.trim();
    if (rawName.length > 32) addError("participants", "Nama maksimal 32 karakter.");
    const displayName = resolvedParticipantName(participant, index);
    const normalized = displayName.toLocaleLowerCase("id-ID");
    if (names.has(normalized)) addError("participants", "Nama orang harus berbeda.");
    names.add(normalized);
    if (ids.has(participant.id)) addError("participants", "Data orang tidak valid.");
    ids.add(participant.id);
    participantIdSet.add(participant.id);
    if (!isMoney(participant.quickAmount)) addError("quick", "Nominal orang harus berupa rupiah bulat yang valid.");
    if (!isMoney(participant.paidAmount, MAX_SUBTOTAL)) addError("payer", "Nominal bayar harus berupa rupiah bulat yang valid.");
  });

  const people: PersonBreakdown[] = bill.participants.map((participant, index) => ({
    id: participant.id,
    name: resolvedParticipantName(participant, index),
    gross: 0,
    discount: 0,
    service: 0,
    tax: 0,
    extraFee: 0,
    rounding: 0,
    total: 0,
    paid: 0,
    net: 0,
    itemShares: [],
  }));

  let subtotal = 0;

  if (bill.mode === "equal") {
    if (!isMoney(bill.equalSubtotal, MAX_SUBTOTAL) || bill.equalSubtotal === 0) {
      addError("equal", "Isi total tagihan yang mau dibagi rata.");
    } else {
      subtotal = bill.equalSubtotal;
      if (people.length > 0) {
        const shares = allocate(subtotal, people.map(() => 1));
        people.forEach((person, index) => { person.gross = shares[index]; });
      }
    }
  } else if (bill.mode === "quick") {
    for (let index = 0; index < people.length; index += 1) {
      people[index].gross = isMoney(bill.participants[index].quickAmount) ? bill.participants[index].quickAmount : 0;
    }
    subtotal = people.reduce((current, person) => current + person.gross, 0);
    if (subtotal === 0) addError("quick", "Isi nominal minimal untuk satu orang.");
    if (subtotal > MAX_SUBTOTAL) addError("quick", "Subtotal terlalu besar.");
  } else if (bill.mode === "itemized") {
    if (bill.items.length < 1 || bill.items.length > MAX_ITEMS) {
      addError("items", `Perlu 1–${MAX_ITEMS} pesanan.`);
    }
    for (const item of bill.items) {
      if (!item.name.trim() || item.name.trim().length > 60) {
        addError("items", "Isi nama pesanan (maksimal 60 karakter).", item.id);
      }
      if (!isMoney(item.unitPrice)) {
        addError("items", "Harga pesanan harus berupa rupiah bulat yang valid.", item.id);
      }
      if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
        addError("items", "Qty pesanan harus 1–99.", item.id);
      }
      const shareEntries = Object.entries(item.shares ?? {});
      const invalidShare = shareEntries.some(
        ([ownerId, weight]) => !participantIdSet.has(ownerId) || !Number.isSafeInteger(weight) || weight < 1 || weight > MAX_SHARE_WEIGHT,
      );
      const activeOwners = shareEntries.filter(([ownerId, weight]) => participantIdSet.has(ownerId) && Number.isSafeInteger(weight) && weight > 0);
      if (invalidShare || activeOwners.length === 0) {
        addError("items", "Pilih minimal satu orang untuk pesanan ini.", item.id);
      }
      if (!isMoney(item.unitPrice) || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
        continue;
      }

      const lineTotal = item.unitPrice * item.quantity;
      subtotal += lineTotal;
      if (invalidShare || activeOwners.length === 0) {
        continue;
      }
      const ownerWeights = people.map((person) => item.shares[person.id] ?? 0);
      const totalWeight = ownerWeights.reduce((sum, weight) => sum + weight, 0);
      const ownerCount = ownerWeights.filter((weight) => weight > 0).length;
      const shares = allocate(lineTotal, ownerWeights);
      for (let index = 0; index < people.length; index += 1) {
        const shareWeight = ownerWeights[index];
        if (!shareWeight) continue;
        people[index].gross += shares[index];
        people[index].itemShares.push({
          itemId: item.id,
          name: item.name.trim(),
          quantity: item.quantity,
          amount: shares[index],
          shareWeight,
          totalWeight,
          ownerCount,
        });
      }
    }
    if (subtotal === 0 && bill.items.length > 0) addError("items", "Subtotal pesanan harus lebih dari Rp0.");
    if (subtotal > MAX_SUBTOTAL) addError("items", "Subtotal terlalu besar.");
  } else {
    addError("mode", "Mode split tidak valid.");
  }

  let discount = 0;
  if (bill.discount.kind === "percent") {
    if (!Number.isSafeInteger(bill.discount.value) || bill.discount.value < 0 || bill.discount.value > 10_000) {
      addError("discount", "Diskon persen harus 0–100%.");
    } else {
      discount = roundHalfUpRatio(subtotal, bill.discount.value);
    }
  } else if (bill.discount.kind === "amount") {
    if (!isMoney(bill.discount.value)) {
      addError("discount", "Diskon harus berupa rupiah bulat yang valid.");
    } else if (bill.discount.value > subtotal) {
      addError("discount", "Diskon tidak boleh melebihi subtotal.");
    } else {
      discount = bill.discount.value;
    }
  } else {
    addError("discount", "Jenis diskon tidak valid.");
  }

  const grossWeights = people.map((person) => person.gross);
  const assignedGrossSum = grossWeights.reduce((sum, weight) => sum + weight, 0);
  if (subtotal > 0 && assignedGrossSum > 0) {
    const allocatableDiscount = Math.min(discount, assignedGrossSum);
    const allocations = allocate(allocatableDiscount, grossWeights);
    people.forEach((person, index) => { person.discount = allocations[index]; });
  }

  const discountedSubtotal = subtotal - discount;
  const netWeights = people.map((person) => person.gross - person.discount);
  const chargeWeights = netWeights.some((weight) => weight > 0) ? netWeights : grossWeights;

  function resolveCharge(charge: Charge, base: number, field: "service" | "tax"): number {
    const label = field === "tax" ? "Pajak" : "Service";
    if (charge.kind === "percent") {
      if (!Number.isSafeInteger(charge.value) || charge.value < 0 || charge.value > 10_000) {
        addError(field, `${label} persen harus 0–100%.`);
        return 0;
      }
      return roundHalfUpRatio(base, charge.value);
    }
    if (charge.kind === "amount") {
      if (!isMoney(charge.value)) {
        addError(field, `${label} nominal tidak valid.`);
        return 0;
      }
      return charge.value;
    }
    addError(field, "Jenis biaya tidak valid.");
    return 0;
  }

  const service = resolveCharge(bill.service, discountedSubtotal, "service");
  const taxBasis: TaxBasis = bill.taxBasis === "subtotal_after_discount" ? "subtotal_after_discount" : "after_service";
  const taxBase = taxBasis === "after_service" ? discountedSubtotal + service : discountedSubtotal;
  const tax = resolveCharge(bill.tax, taxBase, "tax");

  if ((service > 0 || tax > 0) && subtotal === 0) {
    addError("charges", "Biaya belum dapat dibagi tanpa subtotal.");
  } else if (chargeWeights.some((weight) => weight > 0)) {
    const serviceAllocations = allocate(service, chargeWeights);
    people.forEach((person, index) => { person.service = serviceAllocations[index]; });

    const taxWeights = taxBasis === "after_service"
      ? people.map((person) => person.gross - person.discount + person.service)
      : chargeWeights;
    const effectiveTaxWeights = taxWeights.some((weight) => weight > 0) ? taxWeights : chargeWeights;
    const taxAllocations = allocate(tax, effectiveTaxWeights);
    people.forEach((person, index) => { person.tax = taxAllocations[index]; });
  }

  let extraFee = 0;
  if (!isMoney(bill.extraFee.amount)) {
    addError("extraFee", "Biaya lain harus berupa rupiah bulat yang valid.");
  } else {
    extraFee = bill.extraFee.amount;
  }
  if (bill.extraFee.label.trim().length > 40) {
    addError("extraFee", "Nama biaya lain maksimal 40 karakter.");
  }

  if (extraFee > 0) {
    const activeGrossWeights = people.map((person) => (person.gross > 0 ? 1 : 0));
    const equalWeights = activeGrossWeights.some((weight) => weight > 0) ? activeGrossWeights : people.map(() => 1);
    const feeWeights = bill.extraFee.splitBy === "proportional" && chargeWeights.some((weight) => weight > 0)
      ? chargeWeights
      : equalWeights;
    if (feeWeights.some((weight) => weight > 0)) {
      const feeAllocations = allocate(extraFee, feeWeights);
      people.forEach((person, index) => { person.extraFee = feeAllocations[index]; });
    }
  }

  const preRoundingTotals = people.map((person) => person.gross - person.discount + person.service + person.tax + person.extraFee);
  const allocatedPreRoundingSum = preRoundingTotals.reduce((sum, value) => sum + value, 0);
  const preRoundingSum = discountedSubtotal + service + tax + extraFee;

  let rounding = 0;
  if (!Number.isSafeInteger(bill.rounding) || Math.abs(bill.rounding) > MAX_ROUNDING) {
    addError("rounding", `Pembulatan harus di antara −Rp${MAX_ROUNDING.toLocaleString("id-ID")} sampai +Rp${MAX_ROUNDING.toLocaleString("id-ID")}.`);
  } else if (preRoundingSum + bill.rounding < 0) {
    addError("rounding", "Pembulatan negatif tidak boleh melebihi total tagihan.");
  } else {
    rounding = bill.rounding;
  }

  if (rounding > 0 && people.length > 0) {
    const roundWeights = preRoundingTotals.some((value) => value > 0) ? preRoundingTotals : people.map(() => 1);
    const roundAllocations = allocate(rounding, roundWeights);
    people.forEach((person, index) => { person.rounding = roundAllocations[index]; });
  } else if (rounding < 0 && allocatedPreRoundingSum > 0) {
    const cutAmount = Math.min(Math.abs(rounding), allocatedPreRoundingSum);
    const cutAllocations = allocate(cutAmount, preRoundingTotals);
    people.forEach((person, index) => { person.rounding = -cutAllocations[index]; });
  }

  const total = preRoundingSum + rounding;
  if (!Number.isSafeInteger(total) || total > MAX_SUBTOTAL + MAX_MONEY * 3) {
    addError("total", "Total tagihan terlalu besar.");
  }

  people.forEach((person, index) => {
    person.total = preRoundingTotals[index] + person.rounding;
  });

  if (bill.paymentNote.trim().length > 120) {
    addError("payer", "Catatan pembayaran maksimal 120 karakter.");
  }

  let settlements: Settlement[] = [];
  let paidTotal = 0;
  let paidDifference: number | null = null;

  if (bill.payerMode === "single") {
    const payer = people.find((person) => person.id === bill.payerId);
    if (!payer) {
      addError("payer", "Pilih orang yang bayar dulu.");
    } else {
      paidTotal = total;
      people.forEach((person) => {
        person.paid = person.id === payer.id ? total : 0;
        person.net = person.paid - person.total;
      });
      settlements = people
        .filter((person) => person.id !== payer.id && person.total > 0)
        .map((person) => ({
          fromId: person.id,
          fromName: person.name,
          toId: payer.id,
          toName: payer.name,
          amount: person.total,
        }));
    }
  } else if (bill.payerMode === "multi") {
    people.forEach((person, index) => {
      const paid = isMoney(bill.participants[index].paidAmount, MAX_SUBTOTAL) ? bill.participants[index].paidAmount : 0;
      person.paid = paid;
      person.net = paid - person.total;
      paidTotal += paid;
    });
    paidDifference = paidTotal - total;
    if (paidDifference !== 0) {
      addError("payer", "Jumlah yang dibayar belum sama dengan total tagihan.");
    } else {
      settlements = computeMultiSettlements(people);
    }
  } else if (bill.payerMode !== "none") {
    addError("payer", "Mode pembayar tidak valid.");
  }

  if (errors.length === 0) {
    if (people.reduce((current, person) => current + person.total, 0) !== total) {
      addError("total", "Pembagian tidak seimbang.");
    }
    if (bill.payerMode === "single" || bill.payerMode === "multi") {
      const balanceByPerson = new Map(people.map((person) => [person.id, person.net]));
      for (const settlement of settlements) {
        balanceByPerson.set(settlement.fromId, (balanceByPerson.get(settlement.fromId) ?? 0) + settlement.amount);
        balanceByPerson.set(settlement.toId, (balanceByPerson.get(settlement.toId) ?? 0) - settlement.amount);
      }
      if ([...balanceByPerson.values()].some((value) => value !== 0)) {
        addError("payer", "Jumlah transfer tidak seimbang.");
      }
    }
  }

  const receiptDifference = bill.receiptTotal !== null && isMoney(bill.receiptTotal, MAX_SUBTOTAL)
    ? total - bill.receiptTotal
    : null;

  return {
    subtotal,
    discount,
    service,
    tax,
    extraFee,
    rounding,
    total,
    people,
    settlements,
    checks: {
      paidTotal,
      paidDifference,
      receiptDifference,
    },
    errors,
    canProceed: errors.length === 0,
  };
}

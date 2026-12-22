export interface DatedDemoTransaction {
  date: string;
}

export interface DemoSeedTransaction extends DatedDemoTransaction {
  description: string;
  amount: string;
  type: "income" | "expense" | "transfer";
  category?: string;
  reference?: string;
  account?: string;
  source?: string;
  aiConfidence?: string;
}

/** Six varied monthly ledger templates; amounts are major units in NGN. */
export const DEMO_TRANSACTIONS: readonly DemoSeedTransaction[] = [
  { date: "2026-06-03", description: "CUSTOMER PAYMENT - DRESS", amount: "45000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-06-03", description: "CUSTOMER PAYMENT - DRESS ORDER", amount: "45000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-06-10", description: "INSTAGRAM SALES - WEEK 23", amount: "245000.00", type: "income", category: "Sales", account: "Opay Wallet" },
  { date: "2026-06-17", description: "WHATSAPP ORDER PAYMENT", amount: "135000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-06-24", description: "CUSTOMER PAYMENT - ANKARA", amount: "200000.00", type: "income", category: "Sales", account: "GTBank Current" },
  { date: "2026-06-18", description: "DELIVERY PARTNER - LOGISTIC", amount: "12000.00", type: "expense", category: "Transportation", account: "Opay Wallet" },
  { date: "2026-06-09", description: "MTN DATA", amount: "5000.00", type: "expense", category: "Utilities", account: "Opay Wallet" },
  { date: "2026-06-12", description: "FB AD SPEND", amount: "18000.00", type: "expense", category: "Marketing", account: "GTBank Current" },
  { date: "2026-06-15", description: "FABRIC SUPPLIER - ANKARA", amount: "95000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-06-20", description: "FABRIC SUPPLIER - LACE", amount: "110000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-06-01", description: "SHOP RENT", amount: "120000.00", type: "expense", category: "Rent", account: "GTBank Current" },
  { date: "2026-06-28", description: "STAFF SALARY", amount: "60000.00", type: "expense", category: "Salaries", account: "GTBank Current" },
  { date: "2026-06-22", description: "SOFTWARE SUBSCRIPTION", amount: "12000.00", type: "expense", category: "Software", account: "GTBank Current" },
  { date: "2026-06-05", description: "BANK CHARGES", amount: "750.00", type: "expense", category: "Banking", account: "GTBank Current" },
  { date: "2026-06-08", description: "STORE SNACKS - STAFF", amount: "4500.00", type: "expense", category: "Food", account: "Opay Wallet", aiConfidence: "0.3200" },
  { date: "2026-06-30", description: "TRANSFER TO SAVINGS", amount: "50000.00", type: "transfer", account: "GTBank Current" },

  { date: "2026-07-02", description: "CUSTOMER PAYMENT - STYLE", amount: "85000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-07-08", description: "INSTAGRAM SALES - WEEK 27", amount: "245000.00", type: "income", category: "Sales", account: "Opay Wallet" },
  { date: "2026-07-15", description: "WHOLESALE ORDER - RETAIL", amount: "300000.00", type: "income", category: "Sales", account: "GTBank Current" },
  { date: "2026-07-22", description: "CUSTOMER PAYMENT - JUMPSUIT", amount: "45000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-07-29", description: "CUSTOMER PAYMENT - KAFTAN", amount: "90000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-07-16", description: "FULFILMENT - TRIP", amount: "15000.00", type: "expense", category: "Transportation", account: "Opay Wallet" },
  { date: "2026-07-21", description: "DELIVERY UBER", amount: "9000.00", type: "expense", category: "Transportation", account: "Opay Wallet" },
  { date: "2026-07-11", description: "MTN DATA", amount: "5500.00", type: "expense", category: "Utilities", account: "Opay Wallet" },
  { date: "2026-07-14", description: "META ADS", amount: "24000.00", type: "expense", category: "Marketing", account: "GTBank Current" },
  { date: "2026-07-18", description: "FABRIC SUPPLIER - MATERIAL", amount: "87000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-07-01", description: "SHOP RENT", amount: "120000.00", type: "expense", category: "Rent", account: "GTBank Current" },
  { date: "2026-07-30", description: "STAFF SALARY", amount: "65000.00", type: "expense", category: "Salaries", account: "GTBank Current" },
  { date: "2026-07-23", description: "SOFTWARE SUBSCRIPTION", amount: "12000.00", type: "expense", category: "Software", account: "GTBank Current" },
  { date: "2026-07-05", description: "BANK CHARGES", amount: "800.00", type: "expense", category: "Banking", account: "GTBank Current" },
  { date: "2026-07-25", description: "EQUIPMENT - SEWING MACHINE", amount: "75000.00", type: "expense", category: "Equipment", account: "GTBank Current" },
  { date: "2026-07-31", description: "TRANSFER TO SAVINGS", amount: "55000.00", type: "transfer", account: "GTBank Current" },

  { date: "2026-08-05", description: "INSTAGRAM SALES - WEEK 31", amount: "130000.00", type: "income", category: "Sales", account: "Opay Wallet" },
  { date: "2026-08-12", description: "CUSTOMER PAYMENT - GOWN", amount: "85000.00", type: "income", category: "Sales", account: "GTBank Current" },
  { date: "2026-08-19", description: "WHATSAPP ORDER PAYMENT", amount: "110000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-08-26", description: "CUSTOMER PAYMENT - SUIT", amount: "150000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-08-28", description: "TAILORING SERVICE - ALTER", amount: "50000.00", type: "income", category: "Services", account: "Opay Wallet" },
  { date: "2026-08-06", description: "RIDE BY BOLT", amount: "8000.00", type: "expense", category: "Transportation", account: "Opay Wallet" },
  { date: "2026-08-10", description: "MTN DATA", amount: "5200.00", type: "expense", category: "Utilities", account: "Opay Wallet" },
  { date: "2026-08-13", description: "INSTAGRAM BOOST", amount: "14500.00", type: "expense", category: "Marketing", account: "GTBank Current" },
  { date: "2026-08-14", description: "FABRIC SUPPLIER - MATERIAL", amount: "124000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-08-01", description: "SHOP RENT", amount: "120000.00", type: "expense", category: "Rent", account: "GTBank Current" },
  { date: "2026-08-29", description: "STAFF SALARY", amount: "65000.00", type: "expense", category: "Salaries", account: "GTBank Current" },
  { date: "2026-08-22", description: "SOFTWARE SUBSCRIPTION", amount: "13500.00", type: "expense", category: "Software", account: "GTBank Current" },
  { date: "2026-08-05", description: "BANK CHARGES", amount: "850.00", type: "expense", category: "Banking", account: "GTBank Current" },
  { date: "2026-08-03", description: "TAILORING SHOP - SUPPLIES", amount: "28000.00", type: "expense", category: "Other", account: "Opay Wallet" },
  { date: "2026-08-31", description: "TRANSFER TO SAVINGS", amount: "60000.00", type: "transfer", account: "GTBank Current" },

  { date: "2026-09-04", description: "CUSTOMER PAYMENT - OFFICE ORDER", amount: "95000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-09-09", description: "INSTAGRAM SALES - WEEK 36", amount: "260000.00", type: "income", category: "Sales", account: "Opay Wallet" },
  { date: "2026-09-16", description: "WHATSAPP ORDER PAYMENT", amount: "180000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-09-22", description: "CUSTOMER PAYMENT - TWO-PIECE", amount: "115000.00", type: "income", category: "Sales", account: "GTBank Current" },
  { date: "2026-09-27", description: "CUSTOMER PAYMENT - WEDDING GUEST", amount: "190000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-09-06", description: "DELIVERY RIDER - LOGISTICS", amount: "17000.00", type: "expense", category: "Transportation", account: "Opay Wallet" },
  { date: "2026-09-08", description: "MTN DATA", amount: "6000.00", type: "expense", category: "Utilities", account: "Opay Wallet" },
  { date: "2026-09-11", description: "INSTAGRAM PROMOTION", amount: "22000.00", type: "expense", category: "Marketing", account: "GTBank Current" },
  { date: "2026-09-12", description: "FABRIC SUPPLIER - COTTON", amount: "145000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-09-18", description: "FABRIC SUPPLIER - LACE", amount: "105000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-09-01", description: "SHOP RENT", amount: "120000.00", type: "expense", category: "Rent", account: "GTBank Current" },
  { date: "2026-09-28", description: "STAFF SALARY", amount: "68000.00", type: "expense", category: "Salaries", account: "GTBank Current" },
  { date: "2026-09-19", description: "SOFTWARE SUBSCRIPTION", amount: "13000.00", type: "expense", category: "Software", account: "GTBank Current" },
  { date: "2026-09-03", description: "BANK CHARGES", amount: "900.00", type: "expense", category: "Banking", account: "GTBank Current" },
  { date: "2026-09-10", description: "PACKAGING AND LABELS", amount: "24000.00", type: "expense", category: "Other", account: "Opay Wallet" },
  { date: "2026-09-13", description: "STAFF SNACKS", amount: "6500.00", type: "expense", category: "Food", account: "Opay Wallet", aiConfidence: "0.4100" },
  { date: "2026-09-30", description: "TRANSFER TO SAVINGS", amount: "60000.00", type: "transfer", account: "GTBank Current" },

  { date: "2026-10-03", description: "CUSTOMER PAYMENT - WORKWEAR", amount: "72000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-10-08", description: "INSTAGRAM SALES - WEEK 40", amount: "310000.00", type: "income", category: "Sales", account: "Opay Wallet" },
  { date: "2026-10-15", description: "WHOLESALE ORDER - RETAIL", amount: "140000.00", type: "income", category: "Sales", account: "GTBank Current" },
  { date: "2026-10-22", description: "CUSTOMER PAYMENT - JUMPSUIT", amount: "180000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-10-29", description: "CUSTOMER PAYMENT - KAFTAN", amount: "82000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-10-04", description: "DELIVERY PARTNER - LOGISTICS", amount: "14000.00", type: "expense", category: "Transportation", account: "Opay Wallet" },
  { date: "2026-10-09", description: "MTN DATA", amount: "5800.00", type: "expense", category: "Utilities", account: "Opay Wallet" },
  { date: "2026-10-11", description: "SOCIAL MEDIA PROMOTION", amount: "26000.00", type: "expense", category: "Marketing", account: "GTBank Current" },
  { date: "2026-10-13", description: "FABRIC SUPPLIER - COTTON", amount: "110000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-10-20", description: "FABRIC SUPPLIER - PRINT", amount: "135000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-10-01", description: "SHOP RENT", amount: "120000.00", type: "expense", category: "Rent", account: "GTBank Current" },
  { date: "2026-10-28", description: "STAFF SALARY", amount: "70000.00", type: "expense", category: "Salaries", account: "GTBank Current" },
  { date: "2026-10-18", description: "SOFTWARE SUBSCRIPTION", amount: "12000.00", type: "expense", category: "Software", account: "GTBank Current" },
  { date: "2026-10-05", description: "BANK CHARGES", amount: "850.00", type: "expense", category: "Banking", account: "GTBank Current" },
  { date: "2026-10-24", description: "SEWING MACHINE REPAIR", amount: "40000.00", type: "expense", category: "Equipment", account: "GTBank Current" },
  { date: "2026-10-07", description: "SHOP SNACKS", amount: "3200.00", type: "expense", category: "Food", account: "Opay Wallet", aiConfidence: "0.3800" },
  { date: "2026-10-31", description: "TRANSFER TO SAVINGS", amount: "65000.00", type: "transfer", account: "GTBank Current" },

  { date: "2026-11-03", description: "CUSTOMER PAYMENT - PARTY DRESSES", amount: "95000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-11-07", description: "INSTAGRAM SALES - WEEK 45", amount: "280000.00", type: "income", category: "Sales", account: "Opay Wallet" },
  { date: "2026-11-14", description: "WHOLESALE ORDER - RETAIL", amount: "250000.00", type: "income", category: "Sales", account: "GTBank Current" },
  { date: "2026-11-21", description: "WHATSAPP ORDER PAYMENT", amount: "145000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-11-28", description: "CUSTOMER PAYMENT - KAFTAN", amount: "180000.00", type: "income", category: "Sales", account: "Moniepoint Business" },
  { date: "2026-11-04", description: "DELIVERY PARTNER - LOGISTICS", amount: "20000.00", type: "expense", category: "Transportation", account: "Opay Wallet" },
  { date: "2026-11-09", description: "MTN DATA", amount: "6200.00", type: "expense", category: "Utilities", account: "Opay Wallet" },
  { date: "2026-11-10", description: "SOCIAL MEDIA PROMOTION", amount: "32000.00", type: "expense", category: "Marketing", account: "GTBank Current" },
  { date: "2026-11-12", description: "FABRIC SUPPLIER - ANKARA", amount: "175000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-11-19", description: "FABRIC SUPPLIER - LACE", amount: "150000.00", type: "expense", category: "Inventory", account: "GTBank Current" },
  { date: "2026-11-01", description: "SHOP RENT", amount: "120000.00", type: "expense", category: "Rent", account: "GTBank Current" },
  { date: "2026-11-27", description: "STAFF SALARY", amount: "72000.00", type: "expense", category: "Salaries", account: "GTBank Current" },
  { date: "2026-11-17", description: "SOFTWARE SUBSCRIPTION", amount: "14000.00", type: "expense", category: "Software", account: "GTBank Current" },
  { date: "2026-11-05", description: "BANK CHARGES", amount: "1000.00", type: "expense", category: "Banking", account: "GTBank Current" },
  { date: "2026-11-24", description: "PACKAGING AND LABELS", amount: "18000.00", type: "expense", category: "Other", account: "Opay Wallet" },
  { date: "2026-11-15", description: "CASH PURCHASE - STAFF REFRESHMENTS", amount: "7000.00", type: "expense", category: "Food", account: "Opay Wallet", aiConfidence: "0.4400" },
  { date: "2026-11-30", description: "TRANSFER TO SAVINGS", amount: "70000.00", type: "transfer", account: "GTBank Current" },
];

/**
 * Repeat the seed's month templates across the six completed months and the
 * current month-to-date, preserving each transaction's day-of-month pattern.
 */
export function expandDemoTransactions<T extends DatedDemoTransaction>(
  transactions: readonly T[],
  now: Date,
): T[] {
  if (transactions.length === 0) return [];

  const parsed = transactions.map((transaction) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(transaction.date);
    if (!match) throw new Error(`Invalid demo transaction date: ${transaction.date}`);
    return {
      transaction,
      month: Number(match[1]) * 12 + Number(match[2]) - 1,
      day: Number(match[3]),
    };
  });
  const firstTemplateMonth = Math.min(...parsed.map((item) => item.month));
  const lastTemplateMonth = Math.max(...parsed.map((item) => item.month));
  const templateMonthCount = lastTemplateMonth - firstTemplateMonth + 1;
  const currentMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const firstMonth = currentMonth - 6;

  return Array.from({ length: 7 }, (_, offset) => {
    const targetMonth = firstMonth + offset;
    const templateMonth = firstTemplateMonth + (offset % templateMonthCount);
    const year = Math.floor(targetMonth / 12);
    const month = targetMonth % 12;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    return parsed
      .filter((item) => item.month === templateMonth)
      .map(({ transaction, day }) => ({
        transaction,
        day: Math.min(day, daysInMonth),
      }))
      .filter((item) => offset !== 6 || item.day <= now.getUTCDate())
      .map(({ transaction, day }) => {
        const date = new Date(Date.UTC(year, month, day));
        const formattedDate = [
          date.getUTCFullYear().toString().padStart(4, "0"),
          (date.getUTCMonth() + 1).toString().padStart(2, "0"),
          date.getUTCDate().toString().padStart(2, "0"),
        ].join("-");
        return { ...transaction, date: formattedDate };
      });
  }).flat();
}

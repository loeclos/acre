import { addMonthsISO, monthKeyFromDate, parseISODate, shiftMonthKey, todayISO } from "./date";
import { DEFAULT_SETTINGS, type Goal, type Preset, type Snapshot, type Transaction } from "./types";

/**
 * Builds a realistic six-month sample ledger anchored to the current date.
 * The Tauri backend ships the same sample data; this keeps the browser preview identical.
 */
export function createDemoSnapshot(now = new Date()): Snapshot {
  const today = todayISO(now);
  const currentKey = monthKeyFromDate(now);
  const thisYear = now.getFullYear();
  const created = `${Math.min(thisYear, Number(today.slice(0, 4)))}-01-01T09:00:00.000Z`;

  const presets: Preset[] = [
    { id: "preset-starbucks", name: "Morning Starbucks", kind: "expense", category: "Dining", defaultAmountCents: 575, defaultNote: "Oat latte before standup", icon: "coffee", accent: "coral", createdAt: created },
    { id: "preset-groceries", name: "Weekly Groceries", kind: "expense", category: "Groceries", defaultAmountCents: 0, defaultNote: "Market run for the week", icon: "shopping-basket", accent: "moss", createdAt: created },
    { id: "preset-rent", name: "Monthly Rent", kind: "expense", category: "Housing", defaultAmountCents: 185000, defaultNote: "Apartment rent", icon: "house", accent: "sky", createdAt: created },
    { id: "preset-pay", name: "Weekly Pay", kind: "income", category: "Salary", defaultAmountCents: 118000, defaultNote: "Direct deposit", icon: "briefcase", accent: "citrus", createdAt: created },
    { id: "preset-freelance", name: "Freelance Project", kind: "income", category: "Freelance", defaultAmountCents: 0, defaultNote: "Design retainer invoice", icon: "laptop", accent: "indigo", createdAt: created },
    { id: "preset-date", name: "Date Night", kind: "expense", category: "Dining", defaultAmountCents: 0, defaultNote: "Dinner out together", icon: "heart", accent: "rose", createdAt: created },
    { id: "preset-streaming", name: "Streaming", kind: "expense", category: "Subscriptions", defaultAmountCents: 1599, defaultNote: "Monthly streaming plan", icon: "clapperboard", accent: "amber", createdAt: created },
    { id: "preset-commute", name: "Commute Pass", kind: "expense", category: "Transport", defaultAmountCents: 9000, defaultNote: "Monthly metro pass", icon: "train-front", accent: "sky", createdAt: created },
    { id: "preset-gym", name: "Gym Membership", kind: "expense", category: "Fitness", defaultAmountCents: 4200, defaultNote: "Monthly gym dues", icon: "dumbbell", accent: "teal", createdAt: created },
    { id: "preset-amazon", name: "Amazon Run", kind: "expense", category: "Shopping", defaultAmountCents: 0, defaultNote: "Household odds and ends", icon: "package", accent: "amber", createdAt: created },
    { id: "preset-utilities", name: "Utilities", kind: "expense", category: "Utilities", defaultAmountCents: 0, defaultNote: "Power and water bill", icon: "zap", accent: "amber", createdAt: created },
    { id: "preset-pharmacy", name: "Pharmacy", kind: "expense", category: "Health", defaultAmountCents: 0, defaultNote: "Prescription refill", icon: "pill", accent: "teal", createdAt: created },
  ];

  const goalCreated = `${today}T09:00:00.000Z`;
  const goals: Goal[] = [
    {
      id: "goal-car",
      name: "Car fund",
      targetCents: 1_400_000,
      savedCents: 200_000,
      profitSharePct: 15,
      targetDate: addMonthsISO(today, 12),
      icon: "car",
      accent: "coral",
      createdAt: goalCreated,
    },
    {
      id: "goal-emergency",
      name: "Emergency fund",
      targetCents: 600_000,
      savedCents: 150_000,
      profitSharePct: 10,
      targetDate: null,
      icon: "shield",
      accent: "moss",
      createdAt: goalCreated,
    },
    {
      id: "goal-japan",
      name: "Japan trip",
      targetCents: 350_000,
      savedCents: 0,
      profitSharePct: 5,
      targetDate: addMonthsISO(today, 6),
      icon: "plane",
      accent: "citrus",
      createdAt: goalCreated,
    },
  ];

  const transactions: Transaction[] = [];
  let sequence = 0;

  const add = (
    occurredOn: string,
    kind: "expense" | "income",
    amountCents: number,
    category: string,
    note: string,
    presetId: string | null,
  ) => {
    if (occurredOn > today) return;
    sequence += 1;
    const hour = 8 + (sequence % 11);
    transactions.push({
      id: `demo-tx-${String(sequence).padStart(3, "0")}`,
      kind,
      amountCents,
      category,
      note,
      presetId,
      occurredOn,
      createdAt: `${occurredOn}T${String(hour).padStart(2, "0")}:${String((sequence * 7) % 60).padStart(2, "0")}:00.000Z`,
    });
  };

  const dayOf = (key: string, day: number): string => {
    const [year, month] = key.split("-").map(Number);
    const last = new Date(year, month, 0).getDate();
    return `${key}-${String(Math.min(day, last)).padStart(2, "0")}`;
  };

  const coffeeNotes = [
    "Oat latte before standup",
    "Flat white on the walk in",
    "Cold brew and a croissant",
    "Cappuccino for the morning review",
    "Latte before the 10am call",
  ];
  const groceryNotes = [
    "Market run — produce and pantry",
    "Weekly shop: chicken, greens, rice",
    "Fresh produce and coffee beans",
    "Big shop before the week starts",
  ];
  const groceryAmounts = [9840, 11230, 8760, 12450, 10190, 9350];
  const dateNotes = [
    "Dinner at the corner bistro",
    "Ramen and a film downtown",
    "Tapas night on the patio",
    "Wood-fired pizza and a walk",
  ];
  const amazonNotes = [
    "Kitchen drawer organisers",
    "USB-C hub and cables",
    "Running socks and a water bottle",
    "Bookshelf brackets and screws",
  ];
  const amazonAmounts = [3420, 5890, 2175, 7460, 4190, 2875];
  const freelanceJobs: Record<number, { day: number; amount: number; note: string }> = {
    0: { day: 12, amount: 48000, note: "Logo refresh invoice" },
    1: { day: 16, amount: 72000, note: "Landing page build" },
    3: { day: 11, amount: 62000, note: "Design retainer — November" },
    4: { day: 18, amount: 54000, note: "Pitch deck design" },
    5: { day: 9, amount: 85000, note: "Brand sprint final invoice" },
  };

  // Six months, oldest first. Index 5 is the current (partial) month.
  for (let age = 5; age >= 0; age -= 1) {
    const key = shiftMonthKey(currentKey, -age);
    const index = 5 - age;
    const monthStart = parseISODate(`${key}-01`);
    const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
    const monthNumber = monthStart.getMonth() + 1;

    // Fixed monthly commitments.
    add(dayOf(key, 1), "expense", 185000, "Housing", "Apartment rent", "preset-rent");
    add(dayOf(key, 2), "expense", 9000, "Transport", "Monthly metro pass", "preset-commute");
    add(dayOf(key, 3), "expense", 1599, "Subscriptions", "Monthly streaming plan", "preset-streaming");
    add(dayOf(key, 5), "expense", 4200, "Fitness", "Monthly gym dues", "preset-gym");
    add(dayOf(key, 8), "expense", 12850 + ((monthNumber * 719) % 2900), "Utilities", "Power and water bill", "preset-utilities");

    // Weekly pay every Friday that has happened so far.
    let week = 0;
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = dayOf(key, day);
      if (parseISODate(iso).getDay() === 5) {
        week += 1;
        add(iso, "income", 118000, "Salary", week === 1 ? "Direct deposit" : `Direct deposit · week ${week}`, "preset-pay");
      }
    }

    // Freelance income in selected months.
    const job = freelanceJobs[index];
    if (job) add(dayOf(key, job.day), "income", job.amount, "Freelance", job.note, "preset-freelance");

    // A weekday coffee habit, skipping an occasional day.
    let coffeeCount = 0;
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = dayOf(key, day);
      const weekday = parseISODate(iso).getDay();
      if (weekday >= 1 && weekday <= 5) {
        coffeeCount += 1;
        if (coffeeCount % 6 !== 0) {
          add(iso, "expense", 575, "Dining", coffeeNotes[(coffeeCount + index) % coffeeNotes.length], "preset-starbucks");
        }
      }
    }

    // Weekly groceries.
    [6, 13, 20, 27].forEach((day, groceryWeek) => {
      const amount = groceryAmounts[(index + groceryWeek) % groceryAmounts.length];
      add(dayOf(key, day), "expense", amount, "Groceries", groceryNotes[(index + groceryWeek) % groceryNotes.length], "preset-groceries");
    });

    // Second Saturday date night.
    let saturdays = 0;
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = dayOf(key, day);
      if (parseISODate(iso).getDay() === 6) {
        saturdays += 1;
        if (saturdays === 2) {
          add(iso, "expense", 7850 + ((index * 617) % 2400), "Dining", dateNotes[index % dateNotes.length], "preset-date");
        }
      }
    }

    // One online shopping order and one pharmacy visit.
    add(dayOf(key, 9 + (index % 3)), "expense", amazonAmounts[index % amazonAmounts.length], "Shopping", amazonNotes[index % amazonNotes.length], "preset-amazon");
    add(dayOf(key, 17), "expense", 2450 + ((index * 190) % 900), "Health", "Prescription refill", "preset-pharmacy");

    // A few one-off entries without a preset, so item stats show both kinds of grouping.
    if (index === 2) add(dayOf(key, 21), "expense", 14600, "Travel", "Weekend train tickets to the coast", null);
    if (index === 1) add(dayOf(key, 14), "income", 3240, "Investments", "Index fund dividend", null);
    if (index === 4) add(dayOf(key, 22), "expense", 6800, "Entertainment", "Concert tickets with Sam", null);
    if (index === 5) {
      add(dayOf(key, 4), "income", 2899, "Refunds", "Returned the spare monitor", null);
      add(dayOf(key, 11), "expense", 3900, "Entertainment", "Friday film night", null);
    }
  }

  transactions.sort(
    (a, b) => b.occurredOn.localeCompare(a.occurredOn) || b.createdAt.localeCompare(a.createdAt),
  );

  return {
    transactions,
    presets,
    goals,
    settings: { ...DEFAULT_SETTINGS, monthlyBudgetCents: 420000 },
    isDemo: true,
  };
}

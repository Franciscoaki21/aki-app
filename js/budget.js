/** budget.js — pure budget logic (no DOM, no storage). MIT */

/** Format a number as Philippine peso, e.g. "₱1,250.00". */

export function peso(n) {

    return new Intl.NumberFormat('en-PH', {

        style: 'currency', currency: 'PHP',

    }).format(n);

}

/** Date -> "YYYY-MM-DD" in local time. */

export function toISODate(d) {

    const m = String(d.getMonth() + 1).padStart(2, '0');

    const day = String(d.getDate()).padStart(2, '0');

    return `${d.getFullYear()}-${m}-${day}`;

}

/** "YYYY-MM-DD" -> Date at local midnight. */

export function fromISODate(s) {
    const [y, m, d] = String(s).split('-').map(Number);
    if (!y || !m || !d) return new Date(NaN);
    return new Date(y, m - 1, d);
}

export function periodStart(budget, now = new Date()) {
    if (budget.period === 'daily') {
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    if (budget.period === 'monthly') {
        const anniversary = fromISODate(budget.startDate);
        const day = Number.isNaN(anniversary.getTime())
            ? now.getDate()
            : Math.min(anniversary.getDate(), 28);
        let start = new Date(now.getFullYear(), now.getMonth(), day);
        if (start > now) start = new Date(now.getFullYear(), now.getMonth() - 1, day);
        return start;
    }

    const anniversary = fromISODate(budget.startDate);
    const start = Number.isNaN(anniversary.getTime())
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
        : new Date(anniversary.getFullYear(), anniversary.getMonth(), anniversary.getDate());
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.max(0, Math.floor((today - start) / 86400000));
    start.setDate(start.getDate() + Math.floor(diffDays / 7) * 7);
    return start;
}

export function expensesInPeriod(expenses, budget, now = new Date()) {
    const start = periodStart(budget, now);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return expenses.filter((expense) => {
        const date = fromISODate(expense.date);
        return date >= start && date < end;
    });
}
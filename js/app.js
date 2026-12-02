/** app.js - BAON single-page app. */

import * as calc from './budget.js';
import * as db from './db.js';

const view = document.getElementById('view');
const toastEl = document.getElementById('toast');

const DEFAULT_BUDGET = {
  amount: 1000,
  period: 'weekly',
  startDate: calc.toISODate(new Date()),
};

const state = { budget: DEFAULT_BUDGET, expenses: [] };

const categories = {
  food: { label: 'Food', emoji: '🍜' },
  transport: { label: 'Transport', emoji: '🚌' },
  school: { label: 'School', emoji: '📚' },
  load: { label: 'Load', emoji: '📱' },
  shopping: { label: 'Shopping', emoji: '🛍️' },
  other: { label: 'Other', emoji: '✨' },
};

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ESC[char]);

function toast(message) {
  toastEl.innerHTML = `<span>${esc(message)}</span>`;
  toastEl.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { toastEl.hidden = true; }, 3000);
}

async function loadState() {
  state.budget = await db.getSetting('budget', DEFAULT_BUDGET);
  state.expenses = await db.getExpenses();
  state.expenses.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

function renderHome() {
  const periodExpenses = calc.expensesInPeriod(state.expenses, state.budget);
  const spent = periodExpenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const remaining = Number(state.budget.amount) - spent;
  const percent = state.budget.amount > 0 ? Math.min(100, (spent / state.budget.amount) * 100) : 100;
  const status = remaining < 0 ? 'status-over' : remaining <= state.budget.amount * 0.2 ? 'status-warning' : '';
  const totalsByCategory = Object.keys(categories).map((key) => {
    const total = periodExpenses
      .filter((expense) => expense.category === key)
      .reduce((sum, expense) => sum + Number(expense.amount), 0);
    return { key, total };
  }).filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);

  view.innerHTML = `
    <section class="card hero ${status}">
      <p class="muted">Remaining baon</p>
      <p class="big">${calc.peso(remaining)}</p>
      <div class="bar"><i style="width:${percent}%"></i></div>
      <p class="muted">${calc.peso(spent)} spent of ${calc.peso(state.budget.amount)}</p>
    </section>
    <section class="stats">
      <div class="card stat"><span class="muted">Period</span><b>${esc(state.budget.period)}</b></div>
      <div class="card stat"><span class="muted">Expenses</span><b>${periodExpenses.length}</b></div>
    </section>
    <section class="card">
      <h2>By category</h2>
      ${totalsByCategory.length ? totalsByCategory.map(({ key, total }) => `
        <div class="item">
          <div class="emoji">${categories[key].emoji}</div>
          <div class="grow">
            <b>${categories[key].label}</b>
            <div class="catbar"><i style="width:${spent ? (total / spent) * 100 : 0}%"></i></div>
          </div>
          <span class="amt">${calc.peso(total)}</span>
        </div>`).join('') : '<p class="muted">No expenses in this period.</p>'}
    </section>`;
}

function renderAdd() {
  view.innerHTML = `
    <section class="card">
      <h2>Add expense</h2>
      <form id="expenseForm">
        <label>Amount (₱)
          <input class="amount-input" name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00">
        </label>
        <label>Category
          <select name="category">
            ${Object.entries(categories).map(([key, category]) =>
              `<option value="${key}">${category.emoji} ${category.label}</option>`).join('')}
          </select>
        </label>
        <label>Date
          <input name="date" type="date" value="${calc.toISODate(new Date())}" required>
        </label>
        <label>Note (optional)
          <input name="note" type="text" maxlength="80" placeholder="What did you spend on?">
        </label>
        <button class="btn lime" type="submit">Save expense</button>
      </form>
    </section>`;

  document.getElementById('expenseForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = Number(form.get('amount'));
    if (!Number.isFinite(amount) || amount <= 0) {
      toast('Enter a valid amount.');
      return;
    }
    await db.addExpense({
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      amount,
      category: form.get('category'),
      date: form.get('date'),
      note: String(form.get('note')).trim(),
      createdAt: Date.now(),
    });
    await loadState();
    toast('Expense saved.');
    location.hash = '#/history';
  });
}

function renderHistory() {
  view.innerHTML = `
    <section class="card">
      <h2>Expense history</h2>
      ${state.expenses.length ? `
        <ul class="list">
          ${state.expenses.map((expense) => {
            const category = categories[expense.category] || categories.other;
            return `
              <li class="item">
                <div class="emoji">${category.emoji}</div>
                <div class="grow">
                  <b>${esc(expense.note || category.label)}</b>
                  <small>${esc(expense.date)} · ${category.label}</small>
                </div>
                <span class="amt">${calc.peso(expense.amount)}</span>
                <button class="del" type="button" data-delete="${esc(expense.id)}" aria-label="Delete expense">×</button>
              </li>`;
          }).join('')}
        </ul>` : '<p class="muted">No expenses yet.</p>'}
    </section>`;

  view.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      await db.deleteExpense(button.dataset.delete);
      await loadState();
      toast('Expense deleted.');
      renderHistory();
    });
  });
}

function renderSettings() {
  const budget = state.budget;
  view.innerHTML = `
    <section class="card">
      <h2>My baon</h2>
      <form id="budgetForm">
        <label>Allowance amount (₱)
          <input name="amount" type="number" min="1" step="0.01" value="${esc(budget.amount)}" required>
        </label>
        <label>Period
          <select name="period">
            ${['daily', 'weekly', 'monthly'].map((period) =>
              `<option value="${period}" ${period === budget.period ? 'selected' : ''}>${period}</option>`).join('')}
          </select>
        </label>
        <label>Period start date
          <input name="startDate" type="date" value="${esc(budget.startDate)}" required>
        </label>
        <button class="btn lime" type="submit">Save budget</button>
      </form>
    </section>`;

  document.getElementById('budgetForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = Number(form.get('amount'));
    if (!Number.isFinite(amount) || amount <= 0) {
      toast('Enter a valid allowance.');
      return;
    }
    state.budget = {
      amount,
      period: form.get('period'),
      startDate: form.get('startDate'),
    };
    await db.setSetting('budget', state.budget);
    toast('Budget saved.');
  });
}

const routes = {
  home: renderHome,
  add: renderAdd,
  history: renderHistory,
  settings: renderSettings,
};

async function router() {
  const name = location.hash.replace('#/', '') || 'home';
  const render = routes[name] || renderHome;
  document.querySelectorAll('.tabbar a').forEach((link) =>
    link.classList.toggle('active', link.dataset.route === name));
  await render();
  window.scrollTo(0, 0);
  view.focus({ preventScroll: true });
}

window.addEventListener('hashchange', router);
loadState().then(router).catch((error) => {
  console.error(error);
  view.innerHTML = '<section class="card"><h2>Unable to load</h2><p class="muted">Please enable browser storage and refresh.</p></section>';
});